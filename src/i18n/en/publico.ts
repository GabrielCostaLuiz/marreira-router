import type { TextosPublicos } from '../pt/publico';

export const publico = {
  assinatura: 'AI router',

  skill: {
    titulo: 'Skill for AI agents',
    texto: 'What an agent (Claude Code, Codex, OpenCode or any other) needs to know to use this router: address, key, routes, models, X-MR-* headers, errors and how to point each tool here. The key is not included: it is created in the panel and handed over by whoever administers it.',
    instalar: 'Install',
    instalarTexto: 'As a Claude Code skill (applies to every project on the machine), or as instructions for a repository.',
    outrosAgentes: 'Codex and other agents: paste the text below into the repository’s AGENTS.md, or ask the agent to read the skill address before configuring the tool.',
    copiarEndereco: 'Copy the skill address',
  },
} satisfies TextosPublicos;
