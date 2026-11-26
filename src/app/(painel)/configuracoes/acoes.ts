'use server';
// Ações das Configurações. Permissão `configuracoes.editar` (e `equipe.gerenciar` para a equipe) conferida no servidor por `executar`; o fuso muda datas de
// todas as telas, então a revalidação é do painel inteiro.
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { executar } from '@/server/painel/acao';
import { esquemaGeral, esquemaPadroes, salvarGeral, salvarPadroes } from '@/server/painel/configuracoes';
import { convidar, esquemaDoConvite, mudarPapel, PAPEIS_DA_EQUIPE, removerDaEquipe, revogarConvite } from '@/server/painel/equipe';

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

// ─── Equipe (`equipe.gerenciar`) ────────────────────────────────────────────────────────────────────────────────

const idDoMembro = z.string().min(1).max(80);

function atualizarEquipe() {
  revalidatePath('/configuracoes', 'page');
}

export async function acaoConvidar(dados: unknown) {
  return executar('equipe.gerenciar', async (ator) => {
    const r = await convidar(esquemaDoConvite.parse(dados), ator);
    atualizarEquipe();
    return r;
  });
}

export async function acaoRevogarConvite(id: string) {
  return executar('equipe.gerenciar', async (ator) => {
    await revogarConvite(idDoMembro.parse(id), ator);
    atualizarEquipe();
  });
}

export async function acaoMudarPapel(userId: string, papel: unknown) {
  return executar('equipe.gerenciar', async (ator) => {
    await mudarPapel(idDoMembro.parse(userId), z.enum(PAPEIS_DA_EQUIPE).parse(papel), ator);
    atualizarEquipe();
  });
}

export async function acaoRemoverDaEquipe(userId: string) {
  return executar('equipe.gerenciar', async (ator) => {
    await removerDaEquipe(idDoMembro.parse(userId), ator);
    atualizarEquipe();
  });
}
