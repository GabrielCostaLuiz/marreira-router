// Rótulos de UI dos catálogos do roteamento (o `MR.reg` do protótipo), por idioma. As CHAVES vêm da fonte única
// (`src/engine/esquemas.ts` e os enums do banco); o texto mora no dicionário (`src/i18n/pt/rotulos.ts`) e aqui ele
// ganha a cor de cada estado. Tela que enumera estratégia, portão de avanço, estado de conta ou circuito lê daqui.
//
// Quem usa: `rotulosDe(await idiomaDoPedido())` no servidor, `rotulosDe(useIdioma())` no navegador. As constantes
// soltas do fim do arquivo são os rótulos em pt-BR, para as telas que ainda não foram traduzidas.
import type { Estrategia, PortaoDeAvanco } from '@/engine/esquemas';
import type { Idioma } from '@/i18n/idioma';
import { textosDosRotulos } from '@/i18n/rotulos';

export type Lamp = 'go' | 'caution' | 'hold' | 'stop' | 'off' | 'info';
export type EstadoDaConta = 'ok' | 'warn' | 'cooldown' | 'error' | 'paused';
export type EstadoDoCircuito = 'closed' | 'half' | 'open';

const LAMPADA_DA_CONTA: Record<EstadoDaConta, Lamp> = { ok: 'go', warn: 'caution', cooldown: 'hold', error: 'stop', paused: 'off' };
const LAMPADA_DO_CIRCUITO: Record<EstadoDoCircuito, Lamp> = { closed: 'go', half: 'caution', open: 'stop' };

/** O rótulo que o banco guarda (em português) → a chave do dicionário. */
const JANELAS: Record<string, keyof (typeof textosDosRotulos)['pt-BR']['janela']> = { 'Janela de 5 h': 'cincoHoras', Semanal: 'semanal', Créditos: 'creditos' };

const comLampada = <C extends string, T>(textos: Record<C, T>, lampadas: Record<C, Lamp>, montar: (texto: T, lamp: Lamp) => unknown) =>
  Object.fromEntries((Object.keys(lampadas) as C[]).map((c) => [c, montar(textos[c], lampadas[c])]));

function criar(idioma: Idioma) {
  const t = textosDosRotulos[idioma];
  const ESTRATEGIA: Record<Estrategia, { rotulo: string; curto: string; descricao: string }> = t.estrategia;
  const PORTAO: Record<PortaoDeAvanco, { rotulo: string; curto: string }> = t.portao;
  const ESTADO_DA_CONTA = comLampada(t.estadoDaConta, LAMPADA_DA_CONTA, (rotulo, lamp) => ({ rotulo, lamp })) as Record<EstadoDaConta, { rotulo: string; lamp: Lamp }>;
  const CIRCUITO = comLampada(t.circuito, LAMPADA_DO_CIRCUITO, (texto, lamp) => ({ ...texto, lamp })) as Record<EstadoDoCircuito, { rotulo: string; lamp: Lamp; descricao: string }>;
  const TIPO_DE_PROVEDOR: Record<string, { rotulo: string; descricao: string }> = t.tipoDeProvedor;
  const motivos: Record<string, string> = t.motivo;

  /** O código gravado pelo proxy, legível (`falha_quota` → "as tentativas falharam: cota esgotada (429)"). */
  function motivoLegivel(codigo: string | null | undefined): string {
    if (!codigo) return t.semMotivo;
    if (codigo.startsWith('falha_')) {
      const classe = codigo.slice(6);
      // `Object.hasOwn`: o código vem do banco, e `PORTAO.constructor` existiria na cadeia de protótipos.
      return t.asTentativasFalharam(Object.hasOwn(PORTAO, classe) ? PORTAO[classe as PortaoDeAvanco].rotulo.toLowerCase() : classe);
    }
    return Object.hasOwn(motivos, codigo) ? (motivos[codigo] as string) : codigo.replaceAll('_', ' ');
  }

  /** O rótulo gravado de uma janela de cota; o que o provedor chama do próprio jeito passa como veio. */
  const janelaDeCota = (rotulo: string): string => (Object.hasOwn(JANELAS, rotulo) ? t.janela[JANELAS[rotulo] as keyof typeof t.janela] : rotulo);
  /** A identificação gravada da conta: o e-mail passa como está; a chave de API ("chave …1234") sai no idioma. */
  const identificacao = (valor: string): string => {
    const final = /^chave …(.+)$/.exec(valor)?.[1];
    return final ? t.chaveTerminada(final) : valor;
  };

  return { ESTRATEGIA, PORTAO, ESTADO_DA_CONTA, CIRCUITO, TIPO_DE_PROVEDOR, motivoLegivel, janelaDeCota, identificacao };
}

export type Rotulos = ReturnType<typeof criar>;

const prontos = new Map<Idioma, Rotulos>();

/** Os rótulos de um idioma (montados uma vez). */
export function rotulosDe(idioma: Idioma): Rotulos {
  let r = prontos.get(idioma);
  if (!r) prontos.set(idioma, (r = criar(idioma)));
  return r;
}

/** Estado de uma requisição pelo código HTTP final. */
export function estadoDaRequisicao(status: number): { rotulo: string; lamp: Lamp } {
  if (status < 400) return { rotulo: String(status), lamp: 'go' };
  if (status === 429) return { rotulo: '429', lamp: 'hold' };
  if (status === 499) return { rotulo: '499', lamp: 'off' };
  if (status < 500) return { rotulo: String(status), lamp: 'caution' };
  return { rotulo: String(status), lamp: 'stop' };
}

/**
 * O proxy grava um código para todo pedido não servido (`RequestLog.blockReason`): bloqueio da política (chave,
 * escopo, orçamento, IP, modelo) ou falha de entrega (`falha_<classe>` quando as tentativas falharam, `sem_rota` quando
 * nenhuma conta podia atender). Só o bloqueio sai da taxa de sucesso; a falha conta contra.
 */
export function ehBloqueioDaPolitica(codigo: string | null | undefined): boolean {
  return Boolean(codigo) && !codigo!.startsWith('falha_') && codigo !== 'sem_rota';
}

// ─── Em pt-BR, para as telas que ainda não foram traduzidas ──────────────────────────────────────────────────────────
// Some quando a lista de dispensa do guard de texto solto zerar (Fase 6 do plano de idiomas).
export const { ESTRATEGIA, PORTAO, ESTADO_DA_CONTA, CIRCUITO, TIPO_DE_PROVEDOR, motivoLegivel } = rotulosDe('pt-BR');
