// "Testar conta" no menu da conta: o mesmo pedido mínimo da sondagem ("ping", 1 token), feito agora, com o resultado
// aplicado à conta como numa requisição (voltou = sai da espera/erro; 429 = entra em espera). Se a conta respondeu,
// lê também a cota no provedor (conta nova aparece com os medidores sem esperar o primeiro uso). Chama o provedor de
// verdade: só quando alguém clica.
import { textosDoMotor } from '@/i18n/motor';
import { textosDoPainel } from '@/i18n/painel';
import { idiomaDoPedido } from '@/i18n/servidor';
import { mensagemLegivel } from '@/engine/falhas';
import { modeloParaOTeste } from '@/lib/conta-do-teste';
import type { JanelaLida, Voz } from '@/upstream';
import { itemDoCatalogo } from '@/upstream/catalogo';
import { auditar } from '@/server/auditoria';
import { atualizarCotaDaConta } from '@/server/cotas';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto, obterFoto } from '@/server/foto';
import { motivoDaCredencial } from '@/server/proxy/credenciais';
import { aplicarResultadoDaSonda, sondarUmaConta } from '@/server/tarefas/sondagem';
import { Recusa, type Ator } from './acao';
import { modelosDoProvedor } from './modelos-do-provedor';

export type TesteDaConta =
  | {
      ok: true;
      ref: string;
      modelo: string;
      em: number;
      latenciaMs: number;
      cota: JanelaLida[] | null;
      semCota: string | null;
      vozes: Voz[] | null;
      /** A chave foi aceita, mas não pode listar as vozes (permissão que falta): o porquê. */
      semVozes: string | null;
    }
  | { ok: false; ref: string; modelo: string; em: number; status: number; mensagem: string; esperaAte: number | null; soOModelo: boolean; pedeLogin: boolean };

export async function testarConta(contaId: string, ator: Ator): Promise<TesteDaConta> {
  const linha = await db().account.findUnique({ where: { id: contaId }, select: { id: true, alias: true, provider: { select: { id: true, upstreamId: true, models: true } } } });
  if (!linha) throw new Recusa('testeContaSumiu');
  const { provider: p } = linha;
  const ref = `${p.id}@${linha.alias}`;
  let modelo = p.models[0] ?? itemDoCatalogo(p.upstreamId)?.modelos[0]?.id;
  if (!modelo) {
    // Provedor que repassa qualquer id (OpenRouter) nasce sem modelo ligado: o teste usa um da lista ao vivo da própria conta.
    const lista = await modelosDoProvedor(p.id, { contaId });
    modelo = modeloParaOTeste(lista.modelos) ?? undefined;
    if (!modelo && lista.aoVivo.tipo === 'falhou') throw new Recusa('testeListaFalhou', { motivo: lista.aoVivo.mensagem });
  }
  if (!modelo) throw new Recusa('testeSemModelo');

  const servidor = await obterFoto();
  const foto = estadoVivo().sobrepor(servidor.foto, Date.now());
  const conta = foto.contas.find((c) => c.id === contaId);
  if (!conta) throw new Recusa('testeContaForaDaFoto');

  const sonda = await sondarUmaConta({ id: `teste-${contaId}-${Date.now()}`, conta: { contaId, upstreamId: p.upstreamId, provedorId: p.id }, modelo, servidor });
  if (!sonda) throw new Recusa('testeSemSondaGratis');
  const { resultado, vozes, semVozes = null } = sonda;
  const desfecho = aplicarResultadoDaSonda({ conta, modelo, resultado, servidor, fuso: foto.padroes.fuso });

  // O que volta para a tela sai no idioma de quem clicou; o que fica gravado (erro da conta, auditoria), no da instância.
  const idioma = await idiomaDoPedido();
  const t = textosDoPainel[idioma].testes;
  let teste: TesteDaConta;
  if (desfecho.voltou) {
    let cota: JanelaLida[] | null = null;
    let semCota: string | null = null;
    try {
      const lida = await atualizarCotaDaConta(contaId, p.upstreamId, idioma);
      // Sem leitor no motor é "o provedor não informa"; o resto (permissão que falta na chave) diz o motivo.
      if ('semLeitura' in lida) semCota = /not implemented/i.test(lida.semLeitura) ? t.semCotaPorApi : t.cotaNaoLida(lida.semLeitura);
      else cota = lida.janelas;
    } catch (erro) {
      semCota = t.cotaNaoLida(motivoDaCredencial(erro, idioma));
    }
    invalidarFoto();
    teste = { ok: true, ref, modelo, em: Date.now(), latenciaMs: resultado.latenciaMs, cota, semCota, vozes, semVozes };
  } else {
    const falha = resultado.ok ? { status: 0, mensagem: '' } : resultado;
    teste = {
      ok: false,
      ref,
      modelo,
      em: Date.now(),
      status: falha.status,
      mensagem: mensagemLegivel(falha.mensagem, idioma).slice(0, 300),
      esperaAte: desfecho.efeito?.cooldownAte ?? null,
      soOModelo: desfecho.efeito?.porModelo === true,
      pedeLogin: desfecho.efeito?.status === 'error',
    };
  }
  await auditar({
    atorId: ator.id,
    atorNome: ator.nome,
    acao: 'conta.testada',
    alvo: ref,
    detalhe: ({ conta: d }) =>
      teste.ok
        ? d.respondeu(teste.latenciaMs, modelo, teste.semVozes?.slice(0, 80) ?? null)
        : d.falhou(String(teste.status || textosDoMotor[servidor.configuracao.prefs.idioma].semResposta), teste.mensagem.slice(0, 120)),
    ip: ator.ip,
  });
  return teste;
}
