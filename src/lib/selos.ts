// Selo visual de cada provedor (sigla e cor do `MR.reg.catalog` do protótipo). Chave = id do provedor no Gabriel Router
// Router (o alias do 9router). Provedor fora da lista (compatível criado pela pessoa) ganha sigla do id e cor neutra.
// O logotipo vem do 9router: `public/logos/` e o mapa `logos-dos-provedores.json` são gerados pelo
// `scripts/sync-9router.mjs` (não editar à mão). Sem logotipo, fica a sigla.
import type { SeloDoProvedor } from '@/components/pecas';
import LOGOS from './logos-dos-provedores.json';

const CATALOGO: Record<string, [sigla: string, cor: string]> = {
  cc: ['CC', '#d97757'],
  cx: ['CX', '#10a37f'],
  gh: ['GH', '#8b949e'],
  ag: ['AG', '#4f8ef7'],
  cu: ['CU', '#c9c9c9'],
  kr: ['KR', '#9b6bff'],
  oc: ['OC', '#8fa3a0'],
  vertex: ['VX', '#4285f4'],
  glm: ['GL', '#3d7bff'],
  kimi: ['KI', '#b9c3c1'],
  minimax: ['MM', '#f2545b'],
  or: ['OR', '#6467f2'],
  openrouter: ['OR', '#6467f2'],
  ds: ['DS', '#4d6bfe'],
  deepseek: ['DS', '#4d6bfe'],
  an: ['AN', '#d97757'],
  anthropic: ['AN', '#d97757'],
  oa: ['OA', '#10a37f'],
  openai: ['OA', '#10a37f'],
  gm: ['GM', '#4f8ef7'],
  gemini: ['GM', '#4f8ef7'],
  gc: ['GC', '#4f8ef7'],
  groq: ['GQ', '#f55036'],
  cb: ['CB', '#f08a24'],
  cerebras: ['CB', '#f08a24'],
  mi: ['MI', '#fa520f'],
  mistral: ['MI', '#fa520f'],
  xai: ['XA', '#c9c9c9'],
  ol: ['OL', '#8fa3a0'],
  ollama: ['OL', '#8fa3a0'],
  lms: ['LM', '#7d8bff'],
  qw: ['QW', '#615ced'],
  if: ['IF', '#5b8def'],
};

const ARQUIVOS: Record<string, string | undefined> = LOGOS;

/** Caminho do logotipo de um provedor pelo id dele no Gabriel Router (o prefixo do 9router), ou null. */
export function logoDoProvedor(id: string): string | null {
  const arquivo = Object.hasOwn(ARQUIVOS, id) ? ARQUIVOS[id] : undefined;
  return arquivo ? `/logos/${arquivo}` : null;
}

export function seloDoProvedor(p: { id: string; nome: string; cor?: string | null }): SeloDoProvedor {
  const logo = logoDoProvedor(p.id);
  const conhecido = CATALOGO[p.id];
  if (conhecido) return { sigla: conhecido[0], cor: conhecido[1], nome: p.nome, logo };
  const sigla = p.id.replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase() || '{ }';
  return { sigla, cor: p.cor ?? '#a2b4b1', nome: p.nome, logo };
}
