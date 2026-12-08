'use server';
// Busca, imagem e vídeo de teste: vão ao provedor de verdade e gastam do orçamento da chave, então são operação
// (`contas.operar`), não só leitura do painel. A conversa de teste tem rota própria (`/api/painel/conversa`).
import { executar } from '@/server/painel/acao';
import {
  andamentoDoVideoDeTeste,
  buscarDeTeste,
  criarVideoDeTeste,
  esquemaAndamentoDoVideo,
  esquemaBuscaDeTeste,
  esquemaImagemDeTeste,
  esquemaVideoDeTeste,
  gerarImagemDeTeste,
} from '@/server/painel/teste-de-midia';

export async function acaoBuscarDeTeste(dados: unknown) {
  return executar('contas.operar', (ator) => buscarDeTeste(esquemaBuscaDeTeste.parse(dados), ator));
}

export async function acaoGerarImagemDeTeste(dados: unknown) {
  return executar('contas.operar', (ator) => gerarImagemDeTeste(esquemaImagemDeTeste.parse(dados), ator));
}

export async function acaoCriarVideoDeTeste(dados: unknown) {
  return executar('contas.operar', (ator) => criarVideoDeTeste(esquemaVideoDeTeste.parse(dados), ator));
}

export async function acaoAndamentoDoVideo(dados: unknown) {
  return executar('contas.operar', () => andamentoDoVideoDeTeste(esquemaAndamentoDoVideo.parse(dados)));
}
