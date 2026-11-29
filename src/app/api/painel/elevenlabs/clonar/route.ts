// Clonar uma voz do ElevenLabs pelo painel: recebe os áudios de amostra (multipart) e os repassa à conta escolhida.
// Rota e não server action: as amostras passam de 1 MB (o limite das ações). Nada é gravado aqui: o áudio só passa.
//
// Proteção: sessão + permissão pelo `executar` (o mesmo das ações), e só do próprio painel (`recusaDeOrigem`).
import { textosDoPainel } from '@/i18n/painel';
import { textosDe } from '@/i18n/servidor';
import { LIMITE_DA_CLONAGEM } from '@/lib/vozes';
import { executar } from '@/server/painel/acao';
import { recusaDeOrigem, recusado } from '@/server/painel/rota-do-painel';
import { clonarVoz } from '@/server/painel/vozes';

export const dynamic = 'force-dynamic';

/** Folga para os campos e os separadores do multipart, além dos áudios. */
const FOLGA_DO_FORMULARIO = 1024 * 1024;

export async function POST(request: Request) {
  const recusa = await recusaDeOrigem(request);
  if (recusa) return recusa;
  const tamanho = Number(request.headers.get('content-length') ?? 0);
  if (tamanho > LIMITE_DA_CLONAGEM.bytes + FOLGA_DO_FORMULARIO) {
    const t = (await textosDe(textosDoPainel)).envio;
    return recusado(413, t.audiosGrandes, t.audiosGrandesTexto);
  }

  const desfecho = await executar('roteamento.editar', async (ator) => {
    const form = await request.formData().catch(() => null);
    const texto = (campo: string) => {
      const v = form?.get(campo);
      return typeof v === 'string' ? v : '';
    };
    return clonarVoz(
      texto('provedor'),
      {
        contaId: texto('conta'),
        nome: texto('nome'),
        descricao: texto('descricao'),
        removerRuido: texto('removerRuido') === '1',
        autorizado: texto('autorizado') === '1',
        arquivos: (form?.getAll('arquivos') ?? []).filter((a): a is File => a instanceof File),
      },
      ator,
    );
  });
  return Response.json(desfecho, { headers: { 'Cache-Control': 'no-store' } });
}
