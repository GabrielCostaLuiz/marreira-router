// `ARQUIVO_9ROUTER=<data.sqlite> pnpm importar:9router`: importa um 9router direto no banco do `.env`, sem o painel.
// Por padrão só mostra a prévia; com `APLICAR=1` importa contas e combos (nenhuma chave de API é gerada aqui: gere no
// painel, onde o valor aparece uma vez). Recusa banco que não seja local. Nenhum provedor é chamado.
// Projeto "importar" do Vitest (resolve os apelidos do motor do 9router), que só existe quando pedido pelo nome.
import { afterAll, it } from 'vitest';
import { db } from '@/server/db';
import { aplicarImportacao, estadoAtual, lerFonteDo9router, planejarImportacao } from '@/server/importar/nove-router';
import type { Ator } from '@/server/painel/acao';

const ator: Ator = { id: 'cli', nome: 'Linha de comando (pnpm importar:9router)', email: '', papel: 'owner', doisFatores: false, ip: null };

afterAll(() => db().$disconnect());

it('importa um 9router', async () => {
  const arquivo = process.env.ARQUIVO_9ROUTER;
  if (!arquivo) throw new Error('Defina ARQUIVO_9ROUTER com o caminho do data.sqlite do 9router.');
  const host = new URL(process.env.DATABASE_URL ?? '').hostname;
  if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)) throw new Error(`Só roda contra banco local; DATABASE_URL aponta para ${host}. Em produção, importe pelo painel.`);

  const fonte = lerFonteDo9router(arquivo);
  const previa = planejarImportacao(fonte, await estadoAtual(), 'pt-BR');
  const linhas = [
    `9router ${previa.versao ?? '?'}: ${previa.contas.length} conta(s), ${previa.combos.length} combo(s)`,
    ...previa.contas.map((c) => `  ${c.situacao === 'importar' ? '+' : '-'} ${c.prefixo && c.alias ? `${c.prefixo}@${c.alias}` : '(fora)'}  ${c.provedor} · ${c.tipo}${c.ativa ? '' : ' · entra pausada'}${c.motivo ? ` · ${c.motivo}` : ''}`),
    ...previa.combos.map((c) => `  ${c.situacao === 'importar' ? '+' : '-'} combo ${c.id}: ${c.estagios.map((e) => `${e.prefixo}/${e.modelo}`).join(' → ')}${c.ignorados.length ? ` (fora: ${c.ignorados.map((i) => i.ref).join(', ')})` : ''}`),
    ...previa.avisos.map((a) => `  ! ${a}`),
    ...previa.ficaDeFora.map((f) => `  · ${f}`),
  ];
  console.info(linhas.join('\n'));
  if (process.env.APLICAR !== '1') {
    console.info('Só a prévia. Rode de novo com APLICAR=1 para importar.');
    return;
  }
  const r = await aplicarImportacao(fonte, { contas: previa.contas.filter((c) => c.situacao === 'importar').map((c) => c.origemId), combos: true, gerarChave: false }, ator, false);
  console.info(`Importado: ${r.contas.join(', ') || 'nenhuma conta'}; combos: ${r.combos.join(', ') || 'nenhum'}; provedores novos: ${r.provedoresNovos.join(', ') || 'nenhum'}.${r.falhas.length ? ` Falhas: ${r.falhas.join(' ')}` : ''}`);
}, 300_000);
