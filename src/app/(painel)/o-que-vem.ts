// O que cada tela vai mostrar (texto da página provisória enquanto a etapa E6 não chega).
export const O_QUE_VEM: Record<string, string> = {
  overview: 'O tráfego agora: requisições por minuto, contas que pedem atenção e o que mudou desde a última visita.',
  requests: 'Cada requisição com a conta que serviu, o modelo, as tentativas e o rastro da decisão.',
  simulator: 'O plano que o roteador montaria para um pedido, sem chamar provedor (o mesmo do X-MR-Dry-Run).',
  providers: 'Provedores conectados e as contas de cada um: cota, espera, circuito, validade do token.',
  pools: 'Grupos de contas que somam cota, com a estratégia de escolha.',
  combos: 'Combos por estágios: modelo, alvo, estratégia, tentativas e quando passar ao próximo.',
  models: 'Catálogo de modelos com contexto, capacidades e preço de referência.',
  rules: 'Regras que trocam a rota, filtram capacidade ou preferem contas.',
  keys: 'Chaves de API com escopo por conta, modelos liberados, limites e orçamento.',
  integrations: 'Perfis isolados para Claude Code, Codex e outros: nada grava a configuração global.',
  endpoint: 'O endereço da API, os formatos aceitos e um teste rápido.',
  health: 'Circuitos, esperas e o motivo de cada conta fora do ar, com a hora de volta.',
  settings: 'Padrões de roteamento, segurança do painel, retenção e fuso.',
};
