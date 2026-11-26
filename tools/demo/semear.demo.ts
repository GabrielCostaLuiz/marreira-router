// `pnpm demo:semear`: popula o banco de TESTE com a demonstração (ver semear-demo.ts). Projeto "demo" do Vitest, que
// só existe quando pedido pelo nome: o `pnpm test` nunca roda isto.
import { afterAll, expect, it } from 'vitest';
import { db } from '@/server/db';
import { semearDemo } from './semear-demo';

afterAll(() => db().$disconnect());

it('semeia a demonstração', async () => {
  const resumo = await semearDemo();
  console.info(resumo);
  expect(await db().requestLog.count()).toBeGreaterThan(30);
}, 180_000);
