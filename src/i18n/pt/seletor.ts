// O dropdown do painel (`src/components/seletor.tsx`) e o campo de modelo (`seletor-de-modelo.tsx`).
export const seletor = {
  escolha: 'Escolha…',
  buscar: 'Buscar…',
  buscarOuDigitar: 'Buscar ou digitar…',
  nadaEncontrado: 'Nada encontrado',
  usar: (texto: string) => `Usar “${texto}”`,
  digiteOutro: 'ou digite outro valor',
  /** Os grupos do campo de modelo, na ordem em que o roteador resolve o nome pedido. */
  fontes: {
    combos: 'Combos',
    virtuais: 'Modelos virtuais',
    modelos: 'Modelos',
    diretos: 'Direto no provedor',
  },
};

export type TextosDoSeletor = typeof seletor;
