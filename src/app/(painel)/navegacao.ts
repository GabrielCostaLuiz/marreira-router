// Fonte única das áreas e telas do painel (a `MR.routes` + `MR.nav` do protótipo): trilho, menu da área, migalhas e
// paleta Ctrl+K leem daqui, e nenhum caminho do painel é escrito à mão em outro lugar (use `caminhoDa`). Só entra o
// que é da fase 1; revenda (F2), uso e alertas (F3) e nuvem (F4) chegam com as fases deles.
//
// Aqui fica a ESTRUTURA (id, caminho, ícone, permissão). O nome de cada área e de cada tela mora no dicionário
// (`src/i18n/pt/casca.ts`, em `areas` e `telas`), que é tipado pelos ids daqui: tela nova sem nome não compila.
import type { NomeDoIcone } from '@/components/icone';
import type { Permissao } from '@/server/auth/papeis';

type Forma = ReadonlyArray<{ id: string; icone: NomeDoIcone; telas: ReadonlyArray<{ id: string; caminho: string; icone: NomeDoIcone; permissao?: Permissao }> }>;

// Toda tela daqui tem página própria; endereço que não é de nenhuma cai em `[...tela]`, que responde 404 na casca.
const ESTRUTURA = [
  {
    id: 'operacao',
    icone: 'grid',
    telas: [
      { id: 'overview', caminho: '/', icone: 'grid' },
      { id: 'requests', caminho: '/requisicoes', icone: 'list', permissao: 'requisicoes.ver' },
      { id: 'simulator', caminho: '/simulador', icone: 'flask' },
    ],
  },
  {
    id: 'roteamento',
    icone: 'workflow',
    telas: [
      { id: 'providers', caminho: '/provedores', icone: 'plug' },
      { id: 'pools', caminho: '/pools', icone: 'layers' },
      { id: 'combos', caminho: '/combos', icone: 'workflow' },
      { id: 'models', caminho: '/modelos', icone: 'box' },
      { id: 'rules', caminho: '/regras', icone: 'split' },
    ],
  },
  {
    id: 'acesso',
    icone: 'key',
    telas: [
      { id: 'keys', caminho: '/chaves', icone: 'key' },
      { id: 'integrations', caminho: '/integracoes', icone: 'terminal' },
      { id: 'endpoint', caminho: '/endpoint', icone: 'globe' },
    ],
  },
  {
    id: 'observacao',
    icone: 'activity',
    telas: [{ id: 'health', caminho: '/saude', icone: 'activity' }],
  },
  {
    id: 'sistema',
    icone: 'settings',
    telas: [
      { id: 'security', caminho: '/seguranca', icone: 'shield' },
      { id: 'settings', caminho: '/configuracoes', icone: 'settings', permissao: 'configuracoes.editar' },
    ],
  },
] as const satisfies Forma;

export type IdDaArea = (typeof ESTRUTURA)[number]['id'];
export type IdDaTela = (typeof ESTRUTURA)[number]['telas'][number]['id'];
export type Tela = { id: IdDaTela; caminho: string; icone: NomeDoIcone; permissao: Permissao };
export type Area = { id: IdDaArea; icone: NomeDoIcone; telas: Tela[] };

export const AREAS: Area[] = ESTRUTURA.map((a) => ({ id: a.id, icone: a.icone, telas: a.telas.map((t): Tela => ({ id: t.id, caminho: t.caminho, icone: t.icone, permissao: 'permissao' in t ? t.permissao : 'painel.ver' })) }));

export const TELAS = AREAS.flatMap((a) => a.telas);

export function caminhoDa(id: IdDaTela): string {
  const t = TELAS.find((x) => x.id === id);
  if (!t) throw new Error(`tela desconhecida: ${id}`);
  return t.caminho;
}

/** A tela de um caminho (a mais específica: `/combos/novo` cai em `/combos`). */
export function telaDoCaminho(caminho: string): Tela | undefined {
  const exata = TELAS.find((t) => t.caminho === caminho);
  if (exata) return exata;
  return TELAS.filter((t) => t.caminho !== '/' && caminho.startsWith(`${t.caminho}/`)).sort((a, b) => b.caminho.length - a.caminho.length)[0];
}

export function areaDa(t: Tela | undefined): Area {
  return AREAS.find((a) => a.telas.some((x) => x.id === t?.id)) ?? (AREAS[0] as Area);
}
