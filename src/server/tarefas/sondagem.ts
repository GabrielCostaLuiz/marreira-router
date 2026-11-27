// Sondagem ativa: quando a espera de uma conta marcada acaba, um pedido mínimo confirma se ela voltou, antes de uma
// requisição de cliente descobrir do jeito caro. Dois casos marcam a conta (o executor marca na falha):
//   - 429 com renovação anunciada longe ("Resets in 158h"): a conta espera só o teto (`cooldownMaxMin`) e a sonda
//     confirma; o anúncio já errou por dias (voltou em 30 min, ver memória 9routers-inventario);
//   - circuito aberto (falhas seguidas de 5xx/tempo): a sonda fecha o circuito ou o abre de novo.
// Resultado: voltou → limpa como um sucesso; falhou → o mesmo efeito que a falha teria numa requisição (nova espera
// até o teto, circuito de novo, 401 pede login). Erro do PEDIDO (400) também conta como volta: o provedor atendeu
// sem recusar a conta.
//
// A marca vive na memória do processo: só existe para conta que falhou aqui, com tráfego deste roteador. Conta
// importada e parada nunca é sondada.
import { classificarFalha, efeitoNaConta, type ClasseDeFalha, type EfeitoNaConta } from '@/engine/falhas';
import type { Conta } from '@/engine/tipos';
import { logDaArea } from '@/lib/log';
import { estadoVivo } from '@/server/estado';
import { obterFoto, type FotoDoServidor } from '@/server/foto';
import { chamarConta, type Resultado } from '@/server/proxy/executor';

const log = logDaArea('tarefas');
/** A sonda é curta: quem não responde em 30 s está com problema, e a tarefa não pode ficar presa. */
export const PRAZO_DA_SONDA_S = 30;

export type ResultadoDaSondagem = { sondadas: number; voltaram: number; continuam: number };

/** O pedido mínimo: uma palavra, um token de volta, sem stream. O motor traduz para o formato de cada provedor. */
export function corpoDaSonda(modelo: string): Record<string, unknown> {
  return { model: modelo, messages: [{ role: 'user', content: 'ping' }], max_tokens: 1, stream: false };
}

export type DesfechoDaSonda = { voltou: true } | { voltou: false; classe: ClasseDeFalha; efeito: EfeitoNaConta | null };

/**
 * Aplica o resultado de uma chamada de teste à conta (sondagem e "Testar conta"): voltou → limpa como um sucesso, sem
 * entrar na latência; falhou → o mesmo efeito que a falha teria numa requisição. 400 do pedido de teste conta como
 * volta: o provedor atendeu sem recusar a conta. Fecha o corpo da resposta (a sonda não lê o conteúdo).
 */
export function aplicarResultadoDaSonda(a: { conta: Conta; modelo: string; resultado: Resultado; servidor: FotoDoServidor; fuso: string }): DesfechoDaSonda {
  const { conta, resultado } = a;
  const estado = estadoVivo();
  if (resultado.ok) {
    void resultado.resposta.body?.cancel().catch(() => undefined);
    estado.sondagemConfirmou(conta.id, conta);
    return { voltou: true };
  }
  const classe = classificarFalha({ status: resultado.status, mensagem: resultado.mensagem, estourouTempo: resultado.estourouTempo });
  if (classe === 'client' || classe === 'context') {
    estado.sondagemConfirmou(conta.id, conta);
    return { voltou: true };
  }
  const contaComoFalhaSeguida = classe === '5xx' || classe === 'timeout';
  const efeito = efeitoNaConta({
    classe,
    status: resultado.status,
    mensagem: resultado.mensagem,
    agora: Date.now(),
    esperaMaximaMin: a.servidor.configuracao.defaults.cooldownMaxMin,
    renovaEm: resultado.renovaEm,
    falhasSeguidas: estado.falhasSeguidas(conta.id) + (contaComoFalhaSeguida ? 1 : 0),
    fuso: a.fuso,
  });
  estado.registrarFalha(conta.id, efeito, contaComoFalhaSeguida, a.modelo);
  return { voltou: false, classe, efeito };
}

export async function sondarContas(agora = Date.now()): Promise<ResultadoDaSondagem> {
  const servidor = await obterFoto();
  const estado = estadoVivo();
  const foto = estado.sobrepor(servidor.foto, agora);
  const r: ResultadoDaSondagem = { sondadas: 0, voltaram: 0, continuam: 0 };
  for (const alvo of estado.paraSondar(foto, agora)) {
    const conta = foto.contas.find((c) => c.id === alvo.contaId);
    const provedor = conta && foto.provedores.find((p) => p.id === conta.provedorId);
    if (!conta || !provedor) continue;
    r.sondadas++;
    const resultado = await chamarConta({
      id: `sonda-${conta.id}-${agora}`,
      conta: { contaId: conta.id, upstreamId: provedor.upstreamId, provedorId: provedor.id },
      modelo: alvo.modelo,
      endpoint: '/v1/chat/completions',
      corpo: corpoDaSonda(alvo.modelo),
      formato: 'openai',
      cabecalhos: {},
      userAgent: '',
      prazoS: PRAZO_DA_SONDA_S,
      servidor,
    });
    const ref = `${provedor.id}@${conta.alias}`;
    const desfecho = aplicarResultadoDaSonda({ conta, modelo: alvo.modelo, resultado, servidor, fuso: foto.padroes.fuso });
    if (desfecho.voltou) r.voltaram++;
    else r.continuam++;
    log.info({ conta: ref, motivo: alvo.motivo, status: resultado.ok ? 200 : resultado.status }, desfecho.voltou ? 'sondagem: a conta voltou' : 'sondagem: a conta continua fora');
  }
  return r;
}
