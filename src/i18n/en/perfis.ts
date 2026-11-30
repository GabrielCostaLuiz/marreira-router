import type { TextosDosPerfis } from '../pt/perfis';

export const perfis = {
  onde: {
    cursor: 'Settings › Models › OpenAI API Key, with "Override OpenAI Base URL"',
    cline: 'VS Code › Cline › API Provider: "OpenAI Compatible"',
    roo: 'VS Code › Roo Code › API Provider: "OpenAI Compatible"',
    continue: 'Continue config: provider "openai" with apiBase',
    kilo: 'VS Code › Kilo Code › API Provider: "OpenAI Compatible"',
  },
  semModelo: 'choose-a-model',
  coleAChave: (mascara) => `Paste the key ${mascara}`,
  soNestaJanela: 'The variables only apply to this PowerShell window; the rest of the system does not change.',
  soNestaExecucao: 'The variables only apply to this run; the rest of the system does not change.',
  crie: 'Create the profile',

  claudeCode: {
    criar: (pasta) => `New folder at ${pasta}, with the profile’s settings.json (address and models) and the key in a separate file. Your ~/.claude is not touched.`,
    abra: 'Open Claude Code with the profile',
    abrir: (variaveis) => `${variaveis} Without CLAUDE_CONFIG_DIR, Claude Code opens as usual, with your account.`,
  },
  codex: {
    criar: (pasta) => `New folder at ${pasta}, with a config.toml that only knows the router. Your ~/.codex is not touched; the key comes in through the MR_KEY variable.`,
    abra: 'Open Codex with the profile',
    abrir: (variaveis) => `${variaveis} Without CODEX_HOME, Codex opens as usual.`,
  },
  opencode: {
    criar: (pasta) => `New folder at ${pasta}, with an opencode.json just for the router. OpenCode’s global configuration is not touched.`,
    abra: 'Open OpenCode with the profile',
  },
  geminiCli: {
    criar: (pasta) => `New folder at ${pasta}, with the profile’s .gemini/settings.json (model and API key sign-in) and the key in a separate file. Your ~/.gemini is not touched.`,
    abra: 'Open Gemini CLI with the profile',
    abrir: (variaveis) => `${variaveis} Without these variables, Gemini CLI opens as usual.`,
  },
  colar: {
    titulo: 'Paste into the tool',
    texto: (onde, mascara) => `${onde ? `Where: ${onde}. ` : ''}The key is the one you copied when you created it (${mascara}); the panel does not show the value again.`,
    valorCompleto: 'paste the full value',
    modelo: 'Model',
  },
} satisfies TextosDosPerfis;
