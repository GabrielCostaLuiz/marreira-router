import type { TextosDasIntegracoes } from '../pt/integracoes';

export const integracoes = {
  skill: 'Skill for AI agents',

  grupos: {
    terminal: 'Terminal tools',
    editores: 'Editors and extensions',
  },

  moldura: {
    perfil: 'Isolated profile: its own folder and a command to open it.',
    colar: 'Address, key and model to paste into its settings.',
  },

  cartao: {
    gerarPerfil: 'Create profile',
    verOQueColar: 'See what to paste',
  },

  gaveta: {
    tituloDoPerfil: (nome) => `${nome} profile`,
    tituloDeConfigurar: (nome) => `Set up ${nome}`,
    formato: (formato) => `Format ${formato}`,
    semChave: 'No active key.',
    semChaveTexto: 'The tool reaches the router with an API key.',
    criarChave: 'Create a key',
    chave: 'Key used by the tool',
    chaveDica: 'Prefer one key per tool: you can revoke one without taking the others down.',
    modelo: 'Default model',
    modeloDica: 'A combo, virtual model or model that the key allows.',
    modeloRapido: 'Model for background tasks',
    omesmoDoPadrao: 'same as the default',
    modeloRapidoDica: 'Session title and summaries; a cheap model is enough.',
    terminal: 'Terminal',
    criaArquivo: (arquivo) => `Creates ${arquivo}`,
    configuracao: 'Configuration',
    /** A chave de exemplo dos passos, enquanto nenhuma está escolhida: o prefixo real e as reticências. */
    chaveDeExemplo: 'mr_live_…',
    nadaGlobal: 'Nothing global changes.',
    chaveMascarada: 'The key shows masked.',
    nadaGlobalTexto: 'The tool’s own configuration stays yours; the profile lives in its own folder in ~/.marreira. To undo it, delete the folder. The key is typed into the terminal and kept in a file of its own, outside the configuration and the history.',
    chaveMascaradaTexto: 'The panel keeps only the key’s hash: paste the value you copied when you created it. Lost it? Rotate the key in API keys.',
  },
} satisfies TextosDasIntegracoes;
