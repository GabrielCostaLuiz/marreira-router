'use server';
// Conversa de teste: vai ao provedor de verdade e gasta do orçamento da chave, então é operação (`contas.operar`),
// não só leitura do painel.
import { executar } from '@/server/painel/acao';
import { conversarDeTeste, esquemaConversa } from '@/server/painel/conversa';

export async function acaoConversar(dados: unknown) {
  return executar('contas.operar', (ator) => conversarDeTeste(esquemaConversa.parse(dados), ator));
}
