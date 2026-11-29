// Faixas numéricas que aparecem em MAIS DE UM lugar (esquema do banco, ação do painel, campo do formulário). Fonte
// única, sem Zod, para o componente de cliente poder importar sem levar a biblioteca junto.

/**
 * Tempo limite (s) de uma chamada ao provedor. A MESMA faixa na instância, no provedor e no estágio de combo: o
 * provedor novo nasce com o padrão da instância, e com faixas diferentes (1800 lá, 600 aqui) um padrão de 900 s criava
 * provedor que a tela de ajustes se recusava a salvar ("Revise 1 campo") até alguém baixar o valor.
 */
export const TEMPO_LIMITE_S = { min: 5, max: 1800 } as const;
