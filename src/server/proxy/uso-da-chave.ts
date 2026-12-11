// GET /v1/usage: o consumo da própria chave, por dia e por modelo. Cada instância de um produto usa a sua chave e lê o
// seu gasto, sem acesso ao painel. Só números: nada do que foi pedido ou respondido.
import { textosDoProxy } from '@/i18n/proxy';
import { db } from '@/server/db';
import { idiomaDaInstancia, obterFoto } from '@/server/foto';
import { autenticar } from './chave';
import { respostaDeErro } from './respostas';

const MAX_DIAS = 92;

export async function usoDaChave(request: Request): Promise<Response> {
  const auth = await autenticar(request.headers);
  if ('erro' in auth) return respostaDeErro('/v1/models', 401, textosDoProxy[await idiomaDaInstancia()].erros.semChaveValida, { codigo: 'chave_invalida' });
  const pedido = Number(new URL(request.url).searchParams.get('days') ?? 31);
  const dias = Number.isInteger(pedido) && pedido > 0 ? Math.min(pedido, MAX_DIAS) : 31;
  const fuso = (await obterFoto()).foto.padroes.fuso;
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const desde = new Date(new Date(`${hoje}T00:00:00Z`).getTime() - (dias - 1) * 86_400_000);
  const linhas = await db().usageDaily.groupBy({
    by: ['day', 'model'],
    where: { keyId: auth.chave.id, day: { gte: desde } },
    _sum: { requests: true, inputTokens: true, outputTokens: true, costUsd: true, equivUsd: true },
    orderBy: [{ day: 'asc' }, { model: 'asc' }],
  });
  return Response.json(
    {
      today: hoje,
      data: linhas.map((linha) => ({
        day: linha.day.toISOString().slice(0, 10),
        model: linha.model,
        requests: linha._sum.requests ?? 0,
        input_tokens: Number(linha._sum.inputTokens ?? 0),
        output_tokens: Number(linha._sum.outputTokens ?? 0),
        cost_usd: Number(linha._sum.costUsd ?? 0),
        equivalent_usd: Number(linha._sum.equivUsd ?? 0),
      })),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
