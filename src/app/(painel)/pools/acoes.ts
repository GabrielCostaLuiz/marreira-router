'use server';
// Ações da tela de Pools. Sessão e permissão (`roteamento.editar`) conferidas no servidor por `executar`; os dados
// passam pelo mesmo esquema Zod da operação.
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { executar } from '@/server/painel/acao';
import { criarPool, editarPool, esquemaDoPool, excluirPool } from '@/server/painel/pools';

const id = z.string().min(1).max(80);

function atualizar() {
  revalidatePath('/pools', 'layout');
  revalidatePath('/combos', 'layout');
}

export async function acaoCriarPool(dados: unknown) {
  return executar('roteamento.editar', async (ator) => {
    const r = await criarPool(esquemaDoPool.parse(dados), ator);
    atualizar();
    return r;
  });
}

export async function acaoEditarPool(poolId: string, dados: unknown) {
  return executar('roteamento.editar', async (ator) => {
    const r = await editarPool(id.parse(poolId), esquemaDoPool.parse(dados), ator);
    atualizar();
    return r;
  });
}

export async function acaoExcluirPool(poolId: string) {
  return executar('roteamento.editar', async (ator) => {
    await excluirPool(id.parse(poolId), ator);
    atualizar();
  });
}
