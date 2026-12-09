// Interpretação do `model` pedido e do seletor de contas.
//
//   cc/claude-opus-5-5                provedor explícito
//   cc/claude-opus-5-5@principal      … só a conta "principal"
//   cc/claude-opus-5-5@{principal,b}  … uma das duas
//   claude-opus-5-5@tag:time          automático, só contas com a etiqueta "time"
//   claude-opus-5-5@!pessoal          automático, menos a conta "pessoal"
//   dev-pesado | combo:dev-pesado     combo
//   mr/opus                           modelo virtual
//   claude-opus-5-5[1m]               marcador de contexto do Claude Code (tirado antes de rotear)
import type { Conta, Foto, PedidoInterpretado } from './tipos';

const MARCADOR_DE_CONTEXTO = /\[([0-9a-z]+)\]$/i;

export function interpretarModelo(bruto: string, foto: Pick<Foto, 'combos' | 'modelosVirtuais' | 'provedores'>): PedidoInterpretado {
  let texto = bruto.trim();
  let seletor: string[] = [];
  // O seletor é o primeiro `@` que não abre um trecho do nome: no começo ou logo depois de `/` o `@` é do modelo
  // (`cf/@cf/black-forest-labs/flux-1-schnell`, os da Cloudflare).
  const arroba = texto.search(/(?<=[^/])@/);
  if (arroba > 0) {
    seletor = texto
      .slice(arroba + 1)
      .replace(/[{}]/g, '')
      .split(',')
      .map((parte) => parte.trim())
      .filter(Boolean);
    texto = texto.slice(0, arroba);
  }

  let marcadorDeContexto: string | null = null;
  const marcador = MARCADOR_DE_CONTEXTO.exec(texto);
  if (marcador) {
    marcadorDeContexto = marcador[1] ?? null;
    texto = texto.slice(0, marcador.index);
  }

  const base = { bruto, seletor, marcadorDeContexto };
  const idDoCombo = texto.startsWith('combo:') ? texto.slice('combo:'.length) : texto;
  if (foto.combos.some((c) => c.id === idDoCombo)) return { ...base, tipo: 'combo', provedorId: null, modelo: idDoCombo };
  if (foto.modelosVirtuais.some((v) => v.id === texto)) return { ...base, tipo: 'virtual', provedorId: null, modelo: texto };

  const barra = texto.indexOf('/');
  if (barra > 0) {
    const prefixo = texto.slice(0, barra);
    if (foto.provedores.some((p) => p.id === prefixo)) return { ...base, tipo: 'provedor', provedorId: prefixo, modelo: texto.slice(barra + 1) };
  }
  return { ...base, tipo: 'auto', provedorId: null, modelo: texto };
}

/** Uma parte do seletor bate com a conta? `principal`, `cc@principal`, `tag:time` ou o id da conta. */
function bate(conta: Conta, parte: string): boolean {
  if (parte.startsWith('tag:')) return conta.tags.includes(parte.slice('tag:'.length));
  return parte === conta.alias || parte === `${conta.provedorId}@${conta.alias}` || parte === conta.id;
}

/** O seletor aceita a conta? Partes com `!` excluem; sem partes positivas, qualquer conta não excluída serve. */
export function seletorAceita(conta: Conta, seletor: string[]): boolean {
  if (!seletor.length) return true;
  const excluir = seletor.filter((p) => p.startsWith('!')).map((p) => p.slice(1));
  const incluir = seletor.filter((p) => !p.startsWith('!'));
  if (excluir.some((p) => bate(conta, p))) return false;
  return !incluir.length || incluir.some((p) => bate(conta, p));
}

export function refDaConta(conta: Pick<Conta, 'provedorId' | 'alias'>): string {
  return `${conta.provedorId}@${conta.alias}`;
}

/** Curinga simples (`gpt-*`, `*haiku*`), sem diferenciar maiúscula. */
export function casaCuringa(padrao: string, valor: string): boolean {
  const regex = new RegExp(`^${padrao.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`, 'i');
  return regex.test(valor);
}
