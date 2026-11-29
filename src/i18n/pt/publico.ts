// Páginas públicas (sem login): a moldura e a página da skill. O texto da skill em si mora em `skill.ts`.
export const publico = {
  assinatura: 'roteador de IA',

  skill: {
    titulo: 'Skill para agentes de IA',
    texto: 'O que um agente (Claude Code, Codex, OpenCode ou qualquer outro) precisa saber para usar este roteador: endereço, chave, rotas, modelos, cabeçalhos X-MR-*, erros e como apontar cada ferramenta. A chave não vem aqui: ela é criada no painel e passada pela pessoa que administra.',
    instalar: 'Instalar',
    instalarTexto: 'Como skill do Claude Code (vale para todos os projetos da máquina), ou como instrução de um repositório.',
    outrosAgentes: 'Codex e outros agentes: cole o texto abaixo no AGENTS.md do repositório, ou peça ao agente para ler o endereço da skill antes de configurar a ferramenta.',
    copiarEndereco: 'Copiar endereço da skill',
  },
};

export type TextosPublicos = typeof publico;
