import type { TextosDosPapeis } from '../pt/papeis';

export const papeis = {
  owner: { rotulo: 'Owner', descricao: 'Everything, including the vault, the team and deleting the instance.' },
  admin: { rotulo: 'Administrator', descricao: 'Providers, combos, keys and settings. No access to the vault.' },
  finance: { rotulo: 'Finance', descricao: 'Resale and billing: customers, prices, plans and invoices. Does not touch routing or the vault.' },
  operator: { rotulo: 'Operator', descricao: 'Pauses accounts, resets circuits, sees requests. Does not create keys.' },
  viewer: { rotulo: 'Viewer', descricao: 'Read-only dashboards and usage, without seeing request content.' },
} satisfies TextosDosPapeis;
