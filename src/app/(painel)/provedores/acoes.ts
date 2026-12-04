'use server';
// Ações da tela de Provedores e contas. Sessão e permissão conferidas no servidor por `executar`; os dados passam
// pelo mesmo esquema Zod da operação. Conectar, editar, trocar credencial, remover e ajustar o provedor mudam a
// configuração (`roteamento.editar`), e o login pela conta da assinatura também; testar, pausar, religar e mover a
// prioridade são operação do dia a dia (`contas.operar`). Gastar um reset de limite não tem volta: `roteamento.editar`.
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { executar } from '@/server/painel/acao';
import { cancelarLogin, comecarLogin, concluirComEndereco, consultarLogin } from '@/server/painel/login-oauth';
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
import { acrescentarModelo, esquemaIdDoModelo, modelosDeTodosOsProvedores, modelosDoProvedor, removerModelo, restaurarModelo, testarModelo } from '@/server/painel/modelos-do-provedor';
import { testarConta } from '@/server/painel/testar-conta';
import { usarResetDoCodex } from '@/server/painel/resets';
import { apagarVoz, desenharVoz, esquemaDesenhoDeVoz, esquemaVozDesenhada, listarVozes, salvarVozDesenhada } from '@/server/painel/vozes';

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

/** Pedido mínimo à conta agora (chama o provedor de verdade) e leitura da cota; o resultado vale para a rota. */
export async function acaoTestarConta(contaId: string) {
  return executar('contas.operar', async (ator) => {
    const r = await testarConta(id.parse(contaId), ator);
    atualizar();
    return r;
  });
}

/** GASTA um reset de limite da conta do Codex. Não tem volta: é de quem configura o roteamento, não da operação. */
export async function acaoUsarReset(contaId: string) {
  return executar('roteamento.editar', async (ator) => {
    const r = await usarResetDoCodex(id.parse(contaId), ator);
    atualizar();
    return r;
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

// ─── Buscador e testador de modelos ──────────────────────────────────────────────────────────────────────────────
// Listar e testar usam a credencial de uma conta (operação do dia a dia); acrescentar muda a configuração.

const esquemaDaBusca = z.object({ contaId: id.nullish(), renovar: z.boolean().optional() }).optional();

export async function acaoModelosDoProvedor(provedorId: string, opcoes?: unknown) {
  return executar('contas.operar', async () => modelosDoProvedor(id.parse(provedorId), esquemaDaBusca.parse(opcoes) ?? {}));
}

export async function acaoModelosDeTodos() {
  return executar('contas.operar', async () => modelosDeTodosOsProvedores());
}

export async function acaoTestarModelo(provedorId: string, dados: unknown) {
  return executar('contas.operar', async (ator) =>
    testarModelo(id.parse(provedorId), z.object({ modelo: esquemaIdDoModelo, contaId: id.nullish() }).parse(dados), ator),
  );
}

export async function acaoAcrescentarModelo(provedorId: string, dados: unknown) {
  return executar('roteamento.editar', async (ator) => {
    const r = await acrescentarModelo(id.parse(provedorId), z.object({ modelo: esquemaIdDoModelo }).parse(dados), ator);
    atualizar();
    revalidatePath('/modelos');
    return r;
  });
}

export async function acaoRemoverModelo(provedorId: string, dados: unknown) {
  return executar('roteamento.editar', async (ator) => {
    const r = await removerModelo(id.parse(provedorId), z.object({ modelo: esquemaIdDoModelo }).parse(dados), ator);
    atualizar();
    revalidatePath('/modelos');
    return r;
  });
}

export async function acaoRestaurarModelo(provedorId: string, dados: unknown) {
  return executar('roteamento.editar', async (ator) => {
    const r = await restaurarModelo(id.parse(provedorId), z.object({ modelo: esquemaIdDoModelo, servir: z.boolean() }).parse(dados), ator);
    atualizar();
    revalidatePath('/modelos');
    return r;
  });
}

// ─── Login pela conta da assinatura (OAuth) ──────────────────────────────────────────────────────────────────────

const esquemaDestino = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('nova'), alias: z.string().trim().max(24), rotulo: z.string().trim().max(60) }),
  z.object({ tipo: z.literal('conta'), contaId: id }),
]);

export async function acaoComecarLogin(upstreamId: string, destino: unknown) {
  return executar('roteamento.editar', (ator) => comecarLogin(id.parse(upstreamId), esquemaDestino.parse(destino), ator));
}

export async function acaoConcluirLogin(loginId: string, colado: string) {
  return executar('roteamento.editar', async (ator) => {
    const r = await concluirComEndereco(id.parse(loginId), z.string().max(8192).parse(colado), ator);
    atualizar();
    return r;
  });
}

/** O modal chama a cada poucos segundos: código de dispositivo liberado, ou retorno concluído pela rota /callback. */
export async function acaoConsultarLogin(loginId: string) {
  return executar('roteamento.editar', async (ator) => {
    const r = await consultarLogin(id.parse(loginId), ator);
    if (r.estado === 'pronto') atualizar();
    return r;
  });
}

export async function acaoCancelarLogin(loginId: string) {
  return executar('roteamento.editar', async (ator) => cancelarLogin(id.parse(loginId), ator));
}

// ─── Vozes do ElevenLabs: listar e ouvir é operação; apagar (sem volta) muda a conta. ─────────────────────────────

export async function acaoVozes(provedorId: string, opcoes?: unknown) {
  return executar('contas.operar', async () => listarVozes(id.parse(provedorId), z.object({ contaId: id.nullish(), renovar: z.boolean().optional() }).parse(opcoes ?? {})));
}

export async function acaoApagarVoz(provedorId: string, dados: unknown) {
  return executar('roteamento.editar', async (ator) => apagarVoz(id.parse(provedorId), z.object({ contaId: id, vozId: z.string().min(1).max(120) }).parse(dados), ator));
}

/** Gera prévias de uma voz descrita em texto (gasta créditos da conta): quem edita o roteamento. */
export async function acaoDesenharVoz(provedorId: string, dados: unknown) {
  return executar('roteamento.editar', async () => desenharVoz(id.parse(provedorId), esquemaDesenhoDeVoz.parse(dados)));
}

export async function acaoSalvarVozDesenhada(provedorId: string, dados: unknown) {
  return executar('roteamento.editar', async (ator) => salvarVozDesenhada(id.parse(provedorId), esquemaVozDesenhada.parse(dados), ator));
}
