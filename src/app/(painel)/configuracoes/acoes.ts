'use server';
// Ações das Configurações. Permissão `configuracoes.editar` conferida no servidor por `executar`; o fuso muda datas de
// todas as telas, então a revalidação é do painel inteiro.
import { revalidatePath } from 'next/cache';
import { executar } from '@/server/painel/acao';
import { esquemaGeral, esquemaPadroes, salvarGeral, salvarPadroes } from '@/server/painel/configuracoes';

export async function acaoSalvarGeral(dados: unknown) {
  return executar('configuracoes.editar', async (ator) => {
    await salvarGeral(esquemaGeral.parse(dados), ator);
    revalidatePath('/', 'layout');
  });
}

export async function acaoSalvarPadroes(dados: unknown) {
  return executar('configuracoes.editar', async (ator) => {
    await salvarPadroes(esquemaPadroes.parse(dados), ator);
    revalidatePath('/', 'layout');
  });
}
