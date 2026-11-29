// Abas das Configurações (a ordem e o id de cada uma): fonte única da página e do esqueleto dela. O NOME de cada uma mora
// no dicionário (`src/i18n/pt/configuracoes.ts`, `abas.nomes`): aba nova sem nome lá não compila na página.
export const ABAS = ['geral', 'padroes', 'equipe', 'importar', 'auditoria', 'sobre'] as const;
export type Aba = (typeof ABAS)[number];
