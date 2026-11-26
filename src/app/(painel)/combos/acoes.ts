'use server';
// Ações da tela de Combos. Sessão e permissão (`roteamento.editar`) conferidas no servidor por `executar`; os dados
// passam pelo mesmo esquema Zod da operação.
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { executar } from '@/server/painel/acao';
import { alternarCombo, criarCombo, duplicarCombo, editarCombo, esquemaFormularioDoCombo, excluirCombo } from '@/server/painel/combos';

const id = z.string().min(1).max(80);

function atualizar() {
  revalidatePath('/combos', 'layout');
}

export async function acaoCriarCombo(dados: unknown) {
  return executar('roteamento.editar', async (ator) => {
    const r = await criarCombo(esquemaFormularioDoCombo.parse(dados), ator);
    atualizar();
    return r;
  });
}

export async function acaoEditarCombo(comboId: string, dados: unknown) {
  return executar('roteamento.editar', async (ator) => {
    const r = await editarCombo(id.parse(comboId), esquemaFormularioDoCombo.parse(dados), ator);
    atualizar();
    return r;
  });
}

export async function acaoAlternarCombo(comboId: string, ativo: unknown) {
  return executar('roteamento.editar', async (ator) => {
    await alternarCombo(id.parse(comboId), z.boolean().parse(ativo), ator);
    atualizar();
  });
}

export async function acaoDuplicarCombo(comboId: string) {
  return executar('roteamento.editar', async (ator) => {
    const r = await duplicarCombo(id.parse(comboId), ator);
    atualizar();
    return r;
  });
}

export async function acaoExcluirCombo(comboId: string) {
  return executar('roteamento.editar', async (ator) => {
    const r = await excluirCombo(id.parse(comboId), ator);
    atualizar();
    return r;
  });
}
