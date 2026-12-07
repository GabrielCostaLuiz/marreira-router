'use server';
// Conversa de teste: vai ao provedor de verdade e gasta do orçamento da chave, então é operação (`contas.operar`),
// não só leitura do painel.
import { executar } from '@/server/painel/acao';
import { conversarDeTeste, esquemaConversa } from '@/server/painel/conversa';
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

export async function acaoConversar(dados: unknown) {
  return executar('contas.operar', (ator) => conversarDeTeste(esquemaConversa.parse(dados), ator));
}

// Busca, imagem e vídeo de teste: também vão ao provedor de verdade e gastam do orçamento da chave (`contas.operar`).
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
