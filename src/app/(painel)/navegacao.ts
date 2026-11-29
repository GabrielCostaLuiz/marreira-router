// Fonte única das áreas e telas do painel (a `MR.routes` + `MR.nav` do protótipo): trilho, menu da área, migalhas e
// paleta Ctrl+K leem daqui, e nenhum caminho do painel é escrito à mão em outro lugar (use `caminhoDa`). Só entra o
// que é da fase 1; revenda (F2), uso e alertas (F3) e nuvem (F4) chegam com as fases deles.
import type { NomeDoIcone } from '@/components/icone';
import type { Permissao } from '@/server/auth/papeis';

export type Tela = { id: string; rotulo: string; caminho: string; icone: NomeDoIcone; permissao: Permissao };
export type Area = { grupo: string; curto: string; icone: NomeDoIcone; descricao: string; telas: Tela[] };

// Toda tela daqui tem página própria; endereço que não é de nenhuma cai em `[...tela]`, que responde 404 na casca.
const tela = (id: string, rotulo: string, caminho: string, icone: NomeDoIcone, permissao: Permissao = 'painel.ver'): Tela => ({ id, rotulo, caminho, icone, permissao });

export const AREAS: Area[] = [
  {
    grupo: 'Operação',
    curto: 'Operação',
    icone: 'grid',
    descricao: 'O tráfego agora e por onde ele passa',
    telas: [tela('overview', 'Visão geral', '/', 'grid'), tela('requests', 'Requisições', '/requisicoes', 'list', 'requisicoes.ver'), tela('simulator', 'Simulador de rota', '/simulador', 'flask')],
  },
  {
    grupo: 'Roteamento',
    curto: 'Rotas',
    icone: 'workflow',
    descricao: 'Contas, combos e as regras de escolha',
    telas: [
      tela('providers', 'Provedores e contas', '/provedores', 'plug'),
      tela('pools', 'Pools de contas', '/pools', 'layers'),
      tela('combos', 'Combos', '/combos', 'workflow'),
      tela('models', 'Modelos', '/modelos', 'box'),
      tela('rules', 'Regras', '/regras', 'split'),
    ],
  },
  {
    grupo: 'Acesso',
    curto: 'Acesso',
    icone: 'key',
    descricao: 'Quem pode usar o roteador e como',
    telas: [tela('keys', 'Chaves de API', '/chaves', 'key'), tela('integrations', 'Integrações', '/integracoes', 'terminal'), tela('endpoint', 'Endpoint', '/endpoint', 'globe')],
  },
  {
    grupo: 'Observação',
    curto: 'Saúde',
    icone: 'activity',
    descricao: 'Circuitos, esperas e o estado de cada conta',
    telas: [tela('health', 'Saúde', '/saude', 'activity')],
  },
  {
    grupo: 'Sistema',
    curto: 'Sistema',
    icone: 'settings',
    descricao: 'Segurança e preferências',
    telas: [tela('security', 'Segurança da conta', '/seguranca', 'shield'), tela('settings', 'Configurações', '/configuracoes', 'settings', 'configuracoes.editar')],
  },
];

export const TELAS = AREAS.flatMap((a) => a.telas);

export function caminhoDa(id: string): string {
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
