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

/**
 * Texto que vem de FORA (nome de modelo e User-Agent do cliente, mensagem de erro do provedor) antes de ir ao banco. O
 * Postgres recusa o byte nulo em texto e em JSON, e o meio par de substituição em JSON (um emoji cortado pelo `slice`
 * de uma mensagem truncada). Uma recusa dessas derruba a gravação INTEIRA em que o texto está.
 */
export function textoQueOBancoAceita(texto: string): string {
  return (texto.includes('\u0000') ? texto.replaceAll('\u0000', '') : texto).toWellFormed();
}

/** O mesmo em todo texto de dentro de um valor (chaves inclusive). Devolve uma cópia; data e número passam como estão. */
export function aceitoPeloBanco<T>(valor: T): T {
  if (typeof valor === 'string') return textoQueOBancoAceita(valor) as T;
  if (Array.isArray(valor)) return valor.map(aceitoPeloBanco) as T;
  if (valor && typeof valor === 'object' && !(valor instanceof Date)) return Object.fromEntries(Object.entries(valor).map(([k, v]) => [textoQueOBancoAceita(k), aceitoPeloBanco(v)])) as T;
  return valor;
}

/** Devolve o cliente, criado na primeira chamada (o build do Next importa este módulo sem banco). */
export function db(): PrismaClient {
  globalComPrisma.__mrPrisma ??= criar();
  return globalComPrisma.__mrPrisma;
}
