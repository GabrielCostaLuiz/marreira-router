// Importar um 9router pelo painel: recebe o data.sqlite dele (multipart) e devolve a prévia (`etapa=previa`) ou aplica
// a importação (`etapa=aplicar`, com a escolha). Rota e não server action: o arquivo passa de 1 MB (o limite das
// ações). Sem estado entre as etapas: o arquivo vem de novo ao aplicar, e a prévia é refeita com o banco de agora.
//
// Proteção: sessão + permissão pelo `executar` (o mesmo das ações), e só do próprio painel: cabeçalho `x-mr-painel`
// (outro site não manda cabeçalho próprio sem passar pelo CORS) e `Origin`, quando vem, igual ao host.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { pode } from '@/server/auth/papeis';
import { aplicarImportacao, estadoAtual, lerFonteDo9router, planejarImportacao } from '@/server/importar/nove-router';
import { executar, Recusa } from '@/server/painel/acao';

export const dynamic = 'force-dynamic';

const LIMITE_BYTES = 64 * 1024 * 1024;

const esquemaEscolha = z.object({ contas: z.array(z.string().max(80)).max(500), combos: z.boolean(), gerarChave: z.boolean() });

function recusado(status: number, titulo: string, mensagem: string) {
  return Response.json({ ok: false, titulo, mensagem }, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** Grava o envio numa pasta temporária só nossa, lê e apaga (o arquivo tem tokens). */
async function lerEnvio(arquivo: File) {
  const pasta = await mkdtemp(join(tmpdir(), 'mr-import-'));
  try {
    const caminho = join(pasta, 'data.sqlite');
    await writeFile(caminho, Buffer.from(await arquivo.arrayBuffer()), { mode: 0o600 });
    return lerFonteDo9router(caminho);
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
}

export async function POST(request: Request) {
  if (request.headers.get('x-mr-painel') !== '1') return recusado(403, 'Pedido recusado', 'Esta rota só atende o próprio painel.');
  const origem = request.headers.get('origin');
  if (origem && new URL(origem).host !== request.headers.get('host')) return recusado(403, 'Pedido recusado', 'Origem diferente do painel.');

  const desfecho = await executar('roteamento.editar', async (ator) => {
    const form = await request.formData().catch(() => null);
    const arquivo = form?.get('arquivo');
    if (!(arquivo instanceof File) || !arquivo.size) throw new Recusa('Escolha o arquivo data.sqlite do 9router.', 'Falta o arquivo');
    if (arquivo.size > LIMITE_BYTES) throw new Recusa('O arquivo passa de 64 MB. Envie só o data.sqlite (sem a pasta de backups).', 'Arquivo grande demais');
    const fonte = await lerEnvio(arquivo);
    if (form?.get('etapa') !== 'aplicar') return { etapa: 'previa' as const, previa: planejarImportacao(fonte, await estadoAtual()) };
    const escolha = esquemaEscolha.parse(JSON.parse(String(form.get('escolha') ?? '{}')));
    const resultado = await aplicarImportacao(fonte, escolha, ator, pode(ator.papel, 'chaves.gerenciar'));
    revalidatePath('/', 'layout');
    return { etapa: 'aplicar' as const, resultado };
  });
  return Response.json(desfecho, { headers: { 'Cache-Control': 'no-store' } });
}
