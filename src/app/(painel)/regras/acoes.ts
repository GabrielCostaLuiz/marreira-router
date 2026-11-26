'use server';
// Ações da tela de Regras. Sessão e permissão (`roteamento.editar`) conferidas no servidor por `executar`; os dados
// passam pelo mesmo esquema Zod da operação (a forma do motor).
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { executar } from '@/server/painel/acao';
import { alternarRegra, criarRegra, editarRegra, esquemaDaRegra, excluirRegra, moverRegra } from '@/server/painel/regras';

const id = z.string().min(1).max(80);

function atualizar() {
  revalidatePath('/regras', 'layout');
}

export async function acaoCriarRegra(dados: unknown) {
  return executar('roteamento.editar', async (ator) => {
    const r = await criarRegra(esquemaDaRegra.parse(dados), ator);
    atualizar();
    return r;
  });
}

export async function acaoEditarRegra(regraId: string, dados: unknown) {
  return executar('roteamento.editar', async (ator) => {
    await editarRegra(id.parse(regraId), esquemaDaRegra.parse(dados), ator);
    atualizar();
  });
}

export async function acaoAlternarRegra(regraId: string, ativa: unknown) {
  return executar('roteamento.editar', async (ator) => {
    await alternarRegra(id.parse(regraId), z.boolean().parse(ativa), ator);
    atualizar();
  });
}

export async function acaoMoverRegra(regraId: string, direcao: unknown) {
  return executar('roteamento.editar', async (ator) => {
    await moverRegra(id.parse(regraId), z.union([z.literal(-1), z.literal(1)]).parse(direcao), ator);
    atualizar();
  });
}

export async function acaoExcluirRegra(regraId: string) {
  return executar('roteamento.editar', async (ator) => {
    await excluirRegra(id.parse(regraId), ator);
    atualizar();
  });
}
