// `@aws-sdk/credential-providers`: o motor do 9router carrega por `import()` dinâmico só para o Bedrock autenticar
// pela cadeia de credenciais da AWS (perfil, SSO, variáveis). É uma dependência grande que quase ninguém usa, então
// não vem instalada: quem precisar instala o pacote e troca este alias no tsconfig.json pelo módulo de verdade.
function indisponivel(): never {
  throw new Error(
    'Bedrock pela cadeia de credenciais da AWS não está habilitado: instale @aws-sdk/credential-providers e remova o alias dele no tsconfig.json.',
  );
}

export const fromNodeProviderChain = indisponivel;
export const fromIni = indisponivel;
export const fromEnv = indisponivel;
export const fromSSO = indisponivel;
export const fromInstanceMetadata = indisponivel;
export const fromContainerMetadata = indisponivel;
