import type { TextosDoSeletor } from '../pt/seletor';

export const seletor = {
  escolha: 'Choose…',
  buscar: 'Search…',
  buscarOuDigitar: 'Search or type…',
  nadaEncontrado: 'Nothing found',
  usar: (texto) => `Use “${texto}”`,
  digiteOutro: 'or type another value',
  fontes: {
    combos: 'Combos',
    virtuais: 'Virtual models',
    modelos: 'Models',
    diretos: 'Straight to a provider',
  },
} satisfies TextosDoSeletor;
