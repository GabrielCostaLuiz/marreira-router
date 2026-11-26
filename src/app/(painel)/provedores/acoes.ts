'use server';
// Ações da tela de Provedores e contas. Sessão e permissão conferidas no servidor por `executar`; os dados passam
// pelo mesmo esquema Zod da operação. Conectar, editar, trocar credencial, remover e ajustar o provedor mudam a
// configuração (`roteamento.editar`); pausar, religar e mover a prioridade são operação do dia a dia (`contas.operar`).
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { executar } from '@/server/painel/acao';
import {
  adicionarConta,
  ajustarProvedor,
  conectarConta,
  criarProvedorCompativel,
  editarConta,
  esquemaAjustesDoProvedor,
  esquemaCredencial,
  esquemaDadosDaConta,
  esquemaNovaConta,
  esquemaProvedorCompativel,
  moverConta,
  pausarConta,
  religarConta,
  removerConta,
  trocarCredencial,
} from '@/server/painel/provedores';

const id = z.string().min(1).max(80);

function atualizar() {
  revalidatePath('/provedores', 'layout');
}

export async function acaoConectarConta(upstreamId: string, dados: unknown) {
  return executar('roteamento.editar', async (ator) => {
    const r = await conectarConta(id.parse(upstreamId), esquemaNovaConta.parse(dados), ator);
    atualizar();
    return r;
  });
}

export async function acaoCriarProvedorCompativel(dados: unknown) {
  return executar('roteamento.editar', async (ator) => {
    const r = await criarProvedorCompativel(esquemaProvedorCompativel.parse(dados), ator);
    atualizar();
    return r;
  });
}

export async function acaoAdicionarConta(provedorId: string, dados: unknown) {
  return executar('roteamento.editar', async (ator) => {
    const r = await adicionarConta(id.parse(provedorId), esquemaNovaConta.parse(dados), ator);
    atualizar();
    return r;
  });
}

export async function acaoEditarConta(contaId: string, dados: unknown) {
  return executar('roteamento.editar', async (ator) => {
    await editarConta(id.parse(contaId), esquemaDadosDaConta.parse(dados), ator);
    atualizar();
  });
}

export async function acaoTrocarCredencial(contaId: string, credencial: unknown) {
  return executar('roteamento.editar', async (ator) => {
    await trocarCredencial(id.parse(contaId), esquemaCredencial.parse(credencial), ator);
    atualizar();
  });
}

export async function acaoRemoverConta(contaId: string) {
  return executar('roteamento.editar', async (ator) => {
    const r = await removerConta(id.parse(contaId), ator);
    atualizar();
    return r;
  });
}

export async function acaoAjustarProvedor(provedorId: string, dados: unknown) {
  return executar('roteamento.editar', async (ator) => {
    await ajustarProvedor(id.parse(provedorId), esquemaAjustesDoProvedor.parse(dados), ator);
    atualizar();
  });
}

export async function acaoPausarConta(contaId: string) {
  return executar('contas.operar', async (ator) => {
    await pausarConta(id.parse(contaId), ator);
    atualizar();
  });
}

export async function acaoReligarConta(contaId: string) {
  return executar('contas.operar', async (ator) => {
    await religarConta(id.parse(contaId), ator);
    atualizar();
  });
}

export async function acaoMoverConta(contaId: string, direcao: unknown) {
  return executar('contas.operar', async (ator) => {
    await moverConta(id.parse(contaId), z.enum(['subir', 'descer']).parse(direcao), ator);
    atualizar();
  });
}
