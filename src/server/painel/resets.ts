// "Usar reset" do painel: gasta UM reset de limite guardado numa conta do Codex, sempre a pedido de quem clicou (nunca
// sozinho). Reset gasto não volta, então três cuidados:
// - um pedido por vez em cada conta: a trava fica no banco e vale entre os dois processos do deploy sem queda;
// - o id do pedido é gravado ANTES de sair e se repete enquanto não houver resposta: o Codex não gasta duas vezes o mesmo;
// - tudo o que chegou ao provedor vai para a auditoria, com a cota de antes.
// Depois de um reset, a conta sai da espera e a cota é relida: sem isso a rota seguiria pulando a conta até a espera acabar.
import { randomUUID } from 'node:crypto';
import { esquemaResetsDaConta } from '@/engine/esquemas';
import { IDIOMA_PADRAO } from '@/i18n/idioma';
import { idiomaDoPedido } from '@/i18n/servidor';
import { logDaArea } from '@/lib/log';
import { auditar } from '@/server/auditoria';
import { atualizarCotaDaConta } from '@/server/cotas';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto } from '@/server/foto';
import { garantirTokenValido, lerCredenciais, motivoDaCredencial } from '@/server/proxy/credenciais';
import { resgatarResetDoCodex, rotuloDaJanela, UPSTREAM_CODEX, type Resgate } from '@/upstream';
import { Recusa, type Ator } from './acao';

const log = logDaArea('painel');

/** Trava de um processo que morreu no meio sai sozinha. Maior que o prazo do resgate (30 s) mais a renovação do token. */
export const VALIDADE_DA_TRAVA_MS = 120_000;

export type ResultadoDoReset = Resgate & { ref: string; pausada: boolean; cotaRelida: boolean };

export async function usarResetDoCodex(contaId: string, ator: Ator, agora = Date.now()): Promise<ResultadoDoReset> {
  const conta = await db().account.findUnique({ where: { id: contaId }, include: { provider: true, quotas: { orderBy: { label: 'asc' } } } });
  if (!conta) throw new Recusa('contaNaoExiste');
  if (conta.provider.upstreamId !== UPSTREAM_CODEX) throw new Recusa('resetSoNoCodex');
  const ref = `${conta.providerId}@${conta.alias}`;

  const pego = await db().account.updateMany({
    where: { id: contaId, OR: [{ resetRequestAt: null }, { resetRequestAt: { lt: new Date(agora - VALIDADE_DA_TRAVA_MS) } }] },
    data: { resetRequestAt: new Date(agora) },
  });
  if (!pego.count) throw new Recusa('resetEmAndamento', { ref });
  try {
    // Relido DENTRO da trava: outro pedido pode ter acabado de gravar ou de limpar o id.
    const { resetRequestId: pendente } = await db().account.findUniqueOrThrow({ where: { id: contaId }, select: { resetRequestId: true } });
    const credenciais = await lerCredenciais(contaId)
      .then((lidas) => garantirTokenValido(UPSTREAM_CODEX, contaId, lidas))
      .catch(async (erro) => {
        // O motivo vem de fora do dicionário das recusas: sai no idioma de quem clicou.
        throw new Recusa('resetSemCredencial', { motivo: motivoDaCredencial(erro, await idiomaDoPedido()) });
      });
    const { accessToken } = credenciais;
    if (!accessToken) throw new Recusa('resetSemLogin', { ref });
    const idDoPedido = pendente ?? randomUUID();
    await db().account.update({ where: { id: contaId }, data: { resetRequestId: idDoPedido } });

    const resgate = await resgatarResetDoCodex({ ...credenciais, accessToken }, idDoPedido);
    // O id só sai quando a resposta fala DELE. A recusa de um pedido repetido (401 de login vencido, por exemplo) não
    // diz o que houve com o primeiro envio: o id fica, e a próxima tentativa continua sendo o mesmo pedido.
    const encerrado = resgate.resultado !== 'incerto' && !(resgate.resultado === 'recusado' && pendente);
    if (encerrado) await db().account.update({ where: { id: contaId }, data: { resetRequestId: null } });
    log.info({ conta: ref, resultado: resgate.resultado, status: resgate.status, janelas: resgate.janelas }, 'reset de limite pedido ao Codex');

    await auditar({
      atorId: ator.id,
      atorNome: ator.nome,
      acao: 'conta.reset',
      alvo: ref,
      detalhe: (t) => t.conta.reset[resgate.resultado],
      ip: ator.ip,
      antes: { cotas: conta.quotas.map((q) => ({ rotulo: q.label, usadoPct: q.usedPct })), resets: lerResets(conta.limitResets)?.disponiveis ?? null },
      depois: { resultado: resgate.resultado, janelas: resgate.janelas, status: resgate.status },
    });

    if (resgate.resultado === 'resetado' || resgate.resultado === 'ja-aceito') await tirarDaEspera(contaId);
    // Relê para a tela mostrar a cota e a quantidade de resets de agora. Sem resposta do Codex, a leitura ajuda a conferir.
    let cotaRelida = false;
    try {
      cotaRelida = !('semLeitura' in (await atualizarCotaDaConta(contaId, UPSTREAM_CODEX, IDIOMA_PADRAO)));
    } catch (erro) {
      log.warn({ conta: ref, erro: (erro as Error).message }, 'não foi possível reler a cota depois do reset');
    }
    invalidarFoto();
    return { ...resgate, ref, pausada: conta.status === 'paused', cotaRelida };
  } finally {
    await db().account.updateMany({ where: { id: contaId }, data: { resetRequestAt: null } });
  }
}

function lerResets(valor: unknown) {
  const r = esquemaResetsDaConta.safeParse(valor);
  return r.success ? r.data : null;
}

/** As janelas que o reset do Codex cobre; as de revisão e a do Spark ficam fora. */
const JANELAS_DO_RESET = [rotuloDaJanela('session'), rotuloDaJanela('weekly')];
/** Regra do site oficial: só dá para usar quando algum limite coberto tem MENOS de 80% restante. */
const USO_MINIMO_PCT = 20;

export type ResetsNoPainel = {
  disponiveis: number;
  /** O primeiro a vencer (ms); null = o provedor não disse. */
  validoAte: number | null;
  /** O que o reset restaura, nos nomes do provedor (Claude); vazio no Codex. */
  limpa: string[];
  /** Há um pedido enviado sem resposta: o próximo repete o mesmo. */
  semResposta: boolean;
  /** Nenhum limite coberto passou de 20% de uso: pelo site, o Codex nem deixaria usar. */
  poucoARecuperar: boolean;
};

/** O que o cartão da conta mostra, sem o que venceu depois da última leitura. Null = nada a mostrar. */
export function resetsNoPainel(conta: { limitResets: unknown; resetRequestId: string | null; quotas: Array<{ label: string; usedPct: number }> }, agora: number): ResetsNoPainel | null {
  const lidos = lerResets(conta.limitResets);
  const semResposta = conta.resetRequestId !== null;
  if (!lidos && !semResposta) return null;
  const todos = (lidos?.itens ?? []).map((i) => ({ ...i, ate: i.validoAte ? Date.parse(i.validoAte) : Number.NaN }));
  const vencidos = todos.filter((i) => i.ate <= agora);
  const valendo = todos.filter((i) => !(i.ate <= agora));
  const comValidade = valendo.map((i) => i.ate).filter((ate) => Number.isFinite(ate));
  const principais = conta.quotas.filter((q) => JANELAS_DO_RESET.includes(q.label));
  return {
    disponiveis: Math.max(0, (lidos?.disponiveis ?? 0) - vencidos.reduce((n, i) => n + i.quantos, 0)),
    validoAte: comValidade.length ? Math.min(...comValidade) : null,
    limpa: [...new Set(valendo.flatMap((i) => i.limpa))],
    semResposta,
    poucoARecuperar: principais.length > 0 && principais.every((q) => q.usedPct <= USO_MINIMO_PCT),
  };
}

/** O limite voltou: esperas e circuito saem. Conta pausada continua pausada, e a que pede login continua pedindo. */
async function tirarDaEspera(contaId: string): Promise<void> {
  const semEspera = { circuit: 'closed' as const, cooldownUntil: null, modelCooldowns: {} };
  await db().account.updateMany({ where: { id: contaId, status: { in: ['ok', 'warn', 'cooldown'] } }, data: { ...semEspera, status: 'ok', lastError: null } });
  await db().account.updateMany({ where: { id: contaId, status: 'paused' }, data: semEspera });
  estadoVivo().redefinir(contaId);
  invalidarFoto();
}
