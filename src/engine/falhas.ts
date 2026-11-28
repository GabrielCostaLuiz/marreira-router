// O que fazer quando uma tentativa falha: classificar a falha, decidir o próximo passo (outra conta do mesmo estágio,
// próximo estágio ou devolver o erro ao cliente) e o efeito na conta (espera, circuito). Puro: o executor aplica.
import type { PortaoDeAvanco } from './esquemas';
import type { EstagioPlanejado, Instante } from './tipos';

/** `client` = erro do próprio pedido (400, 404, 422…): trocar de conta não resolve, devolve ao cliente. */
export type ClasseDeFalha = PortaoDeAvanco | 'client';

const CONTEXTO_ESTOURADO = /context|too long|too many tokens|maximum.*tokens|token limit|prompt is too long|context_length/i;

export function classificarFalha(falha: { status: number; mensagem: string; estourouTempo?: boolean }): ClasseDeFalha {
  const { status, mensagem } = falha;
  if (falha.estourouTempo || status === 408 || status === 504) return 'timeout';
  if (status === 429) return 'quota';
  if (status === 401 || status === 403) return 'auth';
  if (status === 413 || (status === 400 && CONTEXTO_ESTOURADO.test(mensagem))) return 'context';
  if (status >= 500 || status === 0) return '5xx';
  return 'client';
}

const PERMISSAO_QUE_FALTA = [
  // ElevenLabs: "The API key you used is missing the permission voices_read to execute this operation."
  /missing the permissions? ['"`]?([a-z][\w.:-]*)/i,
  // OpenAI (chave restrita): "You have insufficient permissions for this operation. Missing scopes: api.model.read."
  /missing scopes?:\s*([a-z][\w.:-]*(?:\s*,\s*[a-z][\w.:-]*)*)/i,
];

/**
 * A permissão que falta na chave de API, quando o provedor recusa por isso (chave criada com acesso restrito). A chave
 * VALE (o provedor a reconheceu): o que falta se libera na própria chave, e refazer o login não resolve. `null` = a
 * recusa não é por permissão.
 */
export function permissaoQueFalta(mensagem: string): string | null {
  for (const padrao of PERMISSAO_QUE_FALTA) {
    const achou = padrao.exec(mensagem)?.[1]?.replace(/[.,:]+$/, '');
    if (achou) return achou;
  }
  return null;
}

/**
 * A mensagem do provedor para LER (rastro, último erro da conta, teste no painel): o motor do 9router devolve
 * `[429]: {"error":{"message":"…"}}`; aqui sobra o `message` de dentro (no ElevenLabs, `detail.message`). O que não
 * tiver esse formato fica como veio. Permissão que falta na chave vira o que fazer, em pt-BR.
 * Nunca para a resposta ao cliente nos erros do próprio pedido: lá a mensagem segue intacta.
 */
export function mensagemLegivel(texto: string): string {
  const permissao = permissaoQueFalta(texto);
  if (permissao) return `a chave não tem a permissão ${permissao}: libere essa permissão na chave, no site do provedor, ou use uma chave sem restrição`;
  const semStatus = texto.replace(/^\s*\[\d{3}\]:\s*/, '');
  const inicio = semStatus.indexOf('{');
  if (inicio < 0) return semStatus.trim() || texto;
  try {
    const json = JSON.parse(semStatus.slice(inicio)) as { error?: { message?: unknown } | string; message?: unknown; detail?: { message?: unknown } | string };
    const dentro =
      typeof json.error === 'string'
        ? json.error
        : typeof json.error?.message === 'string'
          ? json.error.message
          : typeof json.message === 'string'
            ? json.message
            : typeof json.detail === 'string'
              ? json.detail
              : typeof json.detail?.message === 'string'
                ? json.detail.message
                : null;
    if (dentro) return `${semStatus.slice(0, inicio).trim()} ${dentro}`.trim();
  } catch {
    // não é JSON inteiro: fica como veio
  }
  return semStatus.trim() || texto;
}

export type ProximoPasso = 'outra-conta' | 'proximo-estagio' | 'devolver';

/**
 * - Erro do pedido: devolve na hora.
 * - Contexto estourado: outra conta com o mesmo modelo não resolve; só um estágio seguinte (outro modelo), se o
 *   portão do estágio deixar.
 * - Demais (cota, 5xx, tempo, credencial): problema da CONTA → tenta a próxima do mesmo estágio enquanto houver
 *   tentativa e candidata; esgotado o estágio, avança só se o portão incluir a classe.
 */
export function decidir(a: { estagio: Pick<EstagioPlanejado, 'avancaEm' | 'tentativas'>; tentativasNoEstagio: number; restamCandidatas: boolean; haProximoEstagio: boolean; classe: ClasseDeFalha }): ProximoPasso {
  const { estagio, classe } = a;
  if (classe === 'client') return 'devolver';
  const avanca = a.haProximoEstagio && estagio.avancaEm.includes(classe);
  if (classe === 'context') return avanca ? 'proximo-estagio' : 'devolver';
  if (a.restamCandidatas && a.tentativasNoEstagio < estagio.tentativas) return 'outra-conta';
  return avanca ? 'proximo-estagio' : 'devolver';
}

/**
 * Repetir na MESMA conta (as "novas tentativas" do provedor) antes de passar à próxima. Só erro 5xx, que costuma
 * passar em segundos: tempo esgotado já custou o prazo inteiro, e cota, credencial ou contexto não mudam repetindo.
 * Circuito que acabou de abrir encerra a repetição.
 */
export function repeteNaMesmaConta(a: { classe: ClasseDeFalha; feitas: number; permitidas: number; circuitoAbriu: boolean }): boolean {
  return a.classe === '5xx' && !a.circuitoAbriu && a.feitas < a.permitidas;
}

/** Pausa antes de repetir na mesma conta (multiplicada pela vez: 0,5 s, 1 s, 1,5 s…). */
export const PAUSA_ANTES_DE_REPETIR_MS = 500;

/** Falhas seguidas de 5xx/tempo que abrem o circuito da conta. */
export const FALHAS_PARA_ABRIR_O_CIRCUITO = 3;

export type EfeitoNaConta = {
  status?: 'cooldown' | 'error';
  cooldownAte?: Instante;
  circuito?: 'open';
  ultimoErro: string;
  /**
   * A espera vale só para o MODELO da tentativa (`Conta.esperasPorModelo`), não para a conta: cota e acesso negado são
   * por modelo (Antigravity tem cota por família; Copilot devolve 403 para modelo fora do plano). Os outros modelos da
   * conta seguem servindo, como no `modelLock_<modelo>` do 9router.
   */
  porModelo?: true;
  /** Quando o provedor anunciou que a cota volta (pode ser dias): a sondagem confirma antes de esperar tanto. */
  renovacaoAnunciada?: Instante;
};

function hora(instante: Instante, fuso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(instante));
}

export function efeitoNaConta(a: {
  classe: ClasseDeFalha;
  status: number;
  mensagem: string;
  agora: Instante;
  /** Teto da espera (min), das configurações. */
  esperaMaximaMin: number;
  /** Quando o provedor diz que a cota renova (`resetsAtMs` do motor do 9router). */
  renovaEm: Instante | null;
  /** Falhas seguidas de 5xx/tempo nesta conta, contando esta. */
  falhasSeguidas: number;
  fuso: string;
}): EfeitoNaConta | null {
  const resumo = `${a.status || 'sem resposta'} · ${mensagemLegivel(a.mensagem).slice(0, 160)}`;
  switch (a.classe) {
    case 'quota': {
      // Um 429 nunca trava a conta por dias: espera no máximo o teto e a sondagem confirma a renovação anunciada
      // (o "Resets in 158h" do Antigravity voltou em 30 minutos, ver memória 9routers-inventario).
      const teto = a.agora + a.esperaMaximaMin * 60_000;
      const ate = a.renovaEm && a.renovaEm > a.agora ? Math.min(a.renovaEm, teto) : teto;
      const anunciada = a.renovaEm && a.renovaEm > teto ? a.renovaEm : undefined;
      return {
        status: 'cooldown',
        cooldownAte: ate,
        porModelo: true,
        ultimoErro: anunciada ? `${resumo} (o provedor diz que volta em ${hora(anunciada, a.fuso)}; confirmando por sondagem)` : resumo,
        ...(anunciada ? { renovacaoAnunciada: anunciada } : {}),
      };
    }
    case 'auth': {
      // 401: o motor do 9router já tentou renovar o token e não deu; precisa de login de novo. Exceto o 401 por
      // permissão que falta na chave (ElevenLabs com chave restrita): a chave vale, só não alcança aquele serviço.
      // 403 nem sempre é credencial morta (Copilot devolve 403 para modelo fora do plano; escopo de OAuth). Nos dois,
      // espera só o modelo e tenta de novo depois, em vez de desligar a conta: os outros modelos dela seguem servindo.
      const semPermissao = permissaoQueFalta(a.mensagem) !== null;
      if (a.status === 401 && !semPermissao) return { status: 'error', circuito: 'open', ultimoErro: `${resumo} (credencial recusada; refaça o login da conta)` };
      return { status: 'cooldown', cooldownAte: a.agora + a.esperaMaximaMin * 60_000, porModelo: true, ultimoErro: semPermissao ? resumo : `${resumo} (acesso negado pelo provedor)` };
    }
    case '5xx':
    case 'timeout':
      return a.falhasSeguidas >= FALHAS_PARA_ABRIR_O_CIRCUITO
        ? { circuito: 'open', cooldownAte: a.agora + Math.min(a.esperaMaximaMin, 5) * 60_000, ultimoErro: `${resumo} (${a.falhasSeguidas} falhas seguidas: circuito aberto)` }
        : { ultimoErro: resumo };
    default:
      return null;
  }
}
