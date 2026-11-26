// O que cada tela vai mostrar (texto da página provisória enquanto a etapa E6 não chega).
export const O_QUE_VEM: Record<string, string> = {
  simulator: 'O plano que o roteador montaria para um pedido, sem chamar provedor (o mesmo do X-MR-Dry-Run).',
  pools: 'Grupos de contas que somam cota, com a estratégia de escolha.',
  models: 'Catálogo de modelos com contexto, capacidades e preço de referência.',
  rules: 'Regras que trocam a rota, filtram capacidade ou preferem contas.',
  integrations: 'Perfis isolados para Claude Code, Codex e outros: nada grava a configuração global.',
  endpoint: 'O endereço da API, os formatos aceitos e um teste rápido.',
  health: 'Circuitos, esperas e o motivo de cada conta fora do ar, com a hora de volta.',
  settings: 'Padrões de roteamento, segurança do painel, retenção e fuso.',
};
