// Os passos para apontar cada ferramenta de código ao roteador (`src/lib/perfis.ts`): a tela de Integrações e a skill
// pública mostram estes textos. O código dos scripts não se traduz; só o que a pessoa lê neles (o pedido da chave).
export const perfis = {
  /** Onde se cola endereço, chave e modelo (ferramentas sem perfil isolado). */
  onde: {
    cursor: 'Configurações › Modelos › OpenAI API Key, com "Override OpenAI Base URL"',
    cline: 'VS Code › Cline › API Provider: "OpenAI Compatible"',
    roo: 'VS Code › Roo Code › API Provider: "OpenAI Compatible"',
    continue: 'config do Continue: provider "openai" com apiBase',
    kilo: 'VS Code › Kilo Code › API Provider: "OpenAI Compatible"',
  },
  semModelo: 'escolha-um-modelo',
  /** Entra entre aspas num comando de shell: sem apóstrofo e sem aspas. */
  coleAChave: (mascara: string) => `Cole a chave ${mascara}`,
  soNestaJanela: 'As variáveis valem só para esta janela do PowerShell; o resto do sistema não muda.',
  soNestaExecucao: 'As variáveis valem só para esta execução; o resto do sistema não muda.',
  crie: 'Crie o perfil',

  claudeCode: {
    criar: (pasta: string) => `Pasta nova em ${pasta}, com o settings.json do perfil (endereço e modelos) e a chave num arquivo à parte. O seu ~/.claude não é tocado.`,
    abra: 'Abra o Claude Code pelo perfil',
    abrir: (variaveis: string) => `${variaveis} Sem o CLAUDE_CONFIG_DIR, o Claude Code abre como sempre, com a sua conta.`,
  },
  codex: {
    criar: (pasta: string) => `Pasta nova em ${pasta}, com um config.toml que só conhece o roteador. O seu ~/.codex não é tocado; a chave entra pela variável MR_KEY.`,
    abra: 'Abra o Codex pelo perfil',
    abrir: (variaveis: string) => `${variaveis} Sem o CODEX_HOME, o Codex abre como sempre.`,
  },
  opencode: {
    criar: (pasta: string) => `Pasta nova em ${pasta}, com um opencode.json só do roteador. A configuração global do OpenCode não é tocada.`,
    abra: 'Abra o OpenCode pelo perfil',
  },
  geminiCli: {
    criar: (pasta: string) => `Pasta nova em ${pasta}, com o .gemini/settings.json do perfil (modelo e entrada por chave de API) e a chave num arquivo à parte. O seu ~/.gemini não é tocado.`,
    abra: 'Abra o Gemini CLI pelo perfil',
    abrir: (variaveis: string) => `${variaveis} Sem essas variáveis, o Gemini CLI abre como sempre.`,
  },
  colar: {
    titulo: 'Cole na ferramenta',
    texto: (onde: string | null, mascara: string) => `${onde ? `Onde: ${onde}. ` : ''}A chave é a que você copiou ao criá-la (${mascara}); o painel não mostra o valor de novo.`,
    valorCompleto: 'cole o valor completo',
    modelo: 'Modelo',
  },
};

export type TextosDosPerfis = typeof perfis;
