'use server';
// Ações da tela de Modelos. Sessão e permissão (`roteamento.editar`) conferidas no servidor por `executar`; os dados
// passam pelo mesmo esquema Zod da operação.
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { executar } from '@/server/painel/acao';
import {
  completarCatalogoPeloPainel,
  criarModeloVirtual,
  editarModeloDoCatalogo,
  editarModeloVirtual,
  esquemaDoModeloDoCatalogo,
  esquemaDoModeloVirtual,
  excluirModeloVirtual,
} from '@/server/painel/modelos';

const id = z.string().min(1).max(200);

function atualizar() {
  revalidatePath('/modelos', 'layout');
}

export async function acaoEditarModeloDoCatalogo(modeloId: string, dados: unknown) {
  return executar('roteamento.editar', async (ator) => {
    await editarModeloDoCatalogo(id.parse(modeloId), esquemaDoModeloDoCatalogo.parse(dados), ator);
    atualizar();
  });
}

export async function acaoCompletarCatalogo() {
  return executar('roteamento.editar', async (ator) => {
    const r = await completarCatalogoPeloPainel(ator);
    atualizar();
    return r;
  });
}

export async function acaoCriarModeloVirtual(dados: unknown) {
  return executar('roteamento.editar', async (ator) => {
    const r = await criarModeloVirtual(esquemaDoModeloVirtual.parse(dados), ator);
    atualizar();
    return r;
  });
}

export async function acaoEditarModeloVirtual(idAtual: string, dados: unknown) {
  return executar('roteamento.editar', async (ator) => {
    const r = await editarModeloVirtual(id.parse(idAtual), esquemaDoModeloVirtual.parse(dados), ator);
    atualizar();
    return r;
  });
}

export async function acaoExcluirModeloVirtual(modeloId: string) {
  return executar('roteamento.editar', async (ator) => {
    const r = await excluirModeloVirtual(id.parse(modeloId), ator);
    atualizar();
    return r;
  });
}
