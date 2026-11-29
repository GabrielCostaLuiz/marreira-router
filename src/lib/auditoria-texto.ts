// Como uma ação do registro de auditoria se lê no painel (fonte única: tabela da aba Auditoria e o CSV). O código da
// ação (`conta.pausada`) fica no banco, e o rótulo é do dicionário (`src/i18n/pt/auditoria.ts`), no idioma de quem olha;
// ação sem rótulo aparece pelo código, nunca some.
import { textosDaAuditoria } from '@/i18n/auditoria';
import type { Idioma } from '@/i18n/idioma';
import type { TextosDaAuditoria } from '@/i18n/pt/auditoria';

export function rotuloDaAcao(acao: string, idioma: Idioma): string {
  const rotulos: Record<string, string> = textosDaAuditoria[idioma].acoes;
  return Object.hasOwn(rotulos, acao) ? (rotulos[acao] as string) : acao;
}

/** Os assuntos do filtro, pelo prefixo da ação (o nome de cada um é do dicionário). */
export const ASSUNTOS_DA_AUDITORIA = {
  contas: ['conta.', 'provedor.', 'catalogo.'],
  chaves: ['chave.'],
  roteamento: ['combo.', 'pool.', 'modelo.', 'modelo-virtual.', 'regra.'],
  acesso: ['login.', '2fa.', 'passkey.'],
  equipe: ['equipe.'],
  sistema: ['configuracoes.', 'importacao.', 'instancia.'],
} satisfies Record<keyof TextosDaAuditoria['assuntos'], string[]>;
export type AssuntoDaAuditoria = keyof typeof ASSUNTOS_DA_AUDITORIA;

/** O que mudou entre o antes e o depois de uma ação: só as chaves de primeiro nível que diferem. */
export function diferencas(antes: unknown, depois: unknown): Array<{ campo: string; antes: string; depois: string }> {
  const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : v === null || v === undefined ? {} : { valor: v });
  const a = obj(antes);
  const d = obj(depois);
  const texto = (v: unknown) => (v === undefined ? '—' : typeof v === 'string' ? v : JSON.stringify(v));
  return [...new Set([...Object.keys(a), ...Object.keys(d)])]
    .filter((k) => JSON.stringify(a[k]) !== JSON.stringify(d[k]))
    .map((campo) => ({ campo, antes: texto(a[campo]), depois: texto(d[campo]) }));
}
