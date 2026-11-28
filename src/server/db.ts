// Cliente único do Prisma 7 (adapter `pg`). Um só por processo, inclusive no hot reload do `next dev`.
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';

const globalComPrisma = globalThis as typeof globalThis & { __mrPrisma?: PrismaClient };

function criar(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL não definida: o Marreira Router não sobe sem banco.');
  // Prazos: sem eles, banco travado (ou pool esgotado) deixava a requisição pendurada para sempre. 5 s para conseguir
  // conexão; 60 s por consulta (a mais pesada do painel, a Visão geral de 7 dias, leva milissegundos; a faxina apaga em
  // lotes de 5 mil).
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url, connectionTimeoutMillis: 5_000, statement_timeout: 60_000 }) });
}

/** Devolve o cliente, criado na primeira chamada (o build do Next importa este módulo sem banco). */
export function db(): PrismaClient {
  globalComPrisma.__mrPrisma ??= criar();
  return globalComPrisma.__mrPrisma;
}
