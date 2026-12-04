// Envio da conversa multimodal do painel: a mídia passa do limite de 1 MiB das Server Actions, por isso usa multipart.
// Mantém as mesmas verificações de origem, sessão e permissão das outras rotas de arquivo do painel.
import { textosDoPainel } from '@/i18n/painel';
import { idiomaDoPedido } from '@/i18n/servidor';
import { executar, Recusa } from '@/server/painel/acao';
import { conversarDeTeste, LIMITE_DA_CONVERSA_BYTES } from '@/server/painel/conversa';
import { recusaDeOrigem, recusado } from '@/server/painel/rota-do-painel';

export const dynamic = 'force-dynamic';

// A folga cobre o histórico máximo de texto (40 × 20 mil caracteres, inclusive escapes JSON) e os limites do multipart.
const FOLGA_DO_FORMULARIO = 6 * 1024 * 1024;
const LIMITE_DO_CORPO = LIMITE_DA_CONVERSA_BYTES + FOLGA_DO_FORMULARIO;

async function formularioComLimite(request: Request): Promise<{ formulario: FormData | null; grande: boolean }> {
  if (!request.body) return { formulario: null, grande: false };
  const leitor = request.body.getReader();
  const partes: Uint8Array[] = [];
  let tamanho = 0;
  try {
    while (true) {
      const parte = await leitor.read();
      if (parte.done) break;
      tamanho += parte.value.byteLength;
      if (tamanho > LIMITE_DO_CORPO) {
        await leitor.cancel();
        return { formulario: null, grande: true };
      }
      partes.push(parte.value);
    }
  } finally {
    leitor.releaseLock();
  }

  const corpo = new Uint8Array(tamanho);
  let deslocamento = 0;
  for (const parte of partes) {
    corpo.set(parte, deslocamento);
    deslocamento += parte.byteLength;
  }
  const recebido = new Request(request.url, { method: request.method, headers: request.headers, body: corpo });
  return { formulario: await recebido.formData().catch(() => null), grande: false };
}

export async function POST(request: Request) {
  const recusa = await recusaDeOrigem(request);
  if (recusa) return recusa;

  const tamanho = Number(request.headers.get('content-length') ?? 0);
  if (tamanho > LIMITE_DO_CORPO) {
    const t = textosDoPainel[await idiomaDoPedido()].envio;
    return recusado(413, t.conversaAnexosGrandes, t.conversaAnexosGrandesTexto);
  }

  const desfecho = await executar('contas.operar', async (ator) => {
    const corpo = await formularioComLimite(request);
    if (corpo.grande) throw new Recusa('conversaAnexosGrandes');
    const form = corpo.formulario;
    const bruto = form?.get('conversa');
    if (typeof bruto !== 'string') throw new Recusa('dadosInvalidos', { problema: null });
    let dados: unknown;
    try {
      dados = JSON.parse(bruto);
    } catch {
      throw new Recusa('dadosInvalidos', { problema: null });
    }
    const arquivos = (form?.getAll('arquivos') ?? []).filter((arquivo): arquivo is File => arquivo instanceof File);
    return conversarDeTeste(dados, ator, arquivos);
  });

  return Response.json(desfecho, { headers: { 'Cache-Control': 'no-store' } });
}
