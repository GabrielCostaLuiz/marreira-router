'use server';
// Ação da tela Endpoint: a economia de tokens da instância (permissão `configuracoes.editar`, conferida por `executar`).
import { revalidatePath } from 'next/cache';
import { esquemaPoliticaDaInstancia } from '@/engine/esquemas';
import { executar } from '@/server/painel/acao';
import { salvarCompressao } from '@/server/painel/configuracoes';

export async function acaoSalvarCompressao(dados: unknown) {
  return executar('configuracoes.editar', async (ator) => {
    await salvarCompressao(esquemaPoliticaDaInstancia.parse(dados), ator);
    revalidatePath('/', 'layout');
  });
}
