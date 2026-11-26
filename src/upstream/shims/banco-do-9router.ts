// Adaptadores de `@/lib/localDb` e `@/models`: a camada de banco do PRÓPRIO 9router, que alguns arquivos de login
// importam por `import()` dinâmico. O Marreira Router tem o banco dele (Prisma/Postgres) e nunca chama esses fluxos.
//
// - `@/lib/localDb` só serve ao `backfillCodexEmails` (faxina do banco do 9router): sem conexões, não há o que fazer.
// - `@/models` só serve ao servidor de callback da CLI do 9router (`oauth/utils/server.js`): recusa com mensagem clara.

export async function getProviderConnections(): Promise<never[]> {
  return [];
}

export async function updateProviderConnection(): Promise<void> {
  // nada a atualizar: as contas do Marreira Router moram no banco dele
}

export async function createProviderConnection(): Promise<never> {
  throw new Error('O login pela CLI do 9router não é usado no Marreira Router: conecte a conta pelo painel.');
}
