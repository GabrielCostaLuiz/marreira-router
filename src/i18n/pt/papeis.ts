// Nome e descrição dos 5 papéis do painel. O que cada um PODE mora em `src/server/auth/papeis.ts`.
import type { Papel } from '@/generated/prisma/client';

export const papeis = {
  owner: { rotulo: 'Proprietário', descricao: 'Tudo, inclusive cofre, equipe e exclusão da instância.' },
  admin: { rotulo: 'Administrador', descricao: 'Provedores, combos, chaves e configurações. Sem acesso ao cofre.' },
  finance: { rotulo: 'Financeiro', descricao: 'Revenda e cobrança: clientes, preços, planos e faturas. Não mexe em roteamento nem no cofre.' },
  operator: { rotulo: 'Operador', descricao: 'Pausa contas, reinicia circuitos, vê requisições. Não cria chaves.' },
  viewer: { rotulo: 'Leitor', descricao: 'Só consulta painéis e uso, sem ver conteúdo de requisições.' },
} satisfies Record<Papel, { rotulo: string; descricao: string }>;

export type TextosDosPapeis = typeof papeis;
