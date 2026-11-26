'use server';
// Ações da tela de Chaves de API. Sessão e permissão são conferidas no servidor por `executar`; os dados passam pelo
// mesmo esquema Zod que a operação usa.
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { executar } from '@/server/painel/acao';
import { criarChave, editarChave, esquemaFormularioDaChave, revogarChave, rotacionarChave } from '@/server/painel/chaves';

const id = z.string().min(1).max(64);

export async function acaoCriarChave(dados: unknown) {
  return executar('chaves.gerenciar', async (ator) => {
    const r = await criarChave(esquemaFormularioDaChave.parse(dados), ator);
    revalidatePath('/chaves');
    return r;
  });
}

export async function acaoEditarChave(chaveId: string, dados: unknown) {
  return executar('chaves.gerenciar', async (ator) => {
    const r = await editarChave(id.parse(chaveId), esquemaFormularioDaChave.parse(dados), ator);
    revalidatePath('/chaves');
    return r;
  });
}

export async function acaoRotacionarChave(chaveId: string, horasDeTroca: number) {
  return executar('chaves.gerenciar', async (ator) => {
    const r = await rotacionarChave(id.parse(chaveId), z.number().int().parse(horasDeTroca), ator);
    revalidatePath('/chaves');
    return { valor: r.valor, anteriorAte: r.anteriorAte?.toISOString() ?? null };
  });
}

export async function acaoRevogarChave(chaveId: string) {
  return executar('chaves.gerenciar', async (ator) => {
    await revogarChave(id.parse(chaveId), ator);
    revalidatePath('/chaves');
    return null;
  });
}
