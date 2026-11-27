// Resposta no formato Gemini (`/v1beta/models/{modelo}:generateContent` e `:streamGenerateContent`). O pedido Gemini
// entra no motor do 9router como Antigravity (o tradutor dele aceita o corpo Gemini puro e é o mais completo: thinking,
// topK, imagem), e a resposta volta em SSE Antigravity, com o objeto dentro de `{"response": …}`. O cliente Gemini
// (SDK @google/genai, Gemini CLI) espera o objeto sem o envelope: no stream, um `data:` por pedaço; sem stream, um
// GenerateContentResponse só, juntando os pedaços.

type Parte = Record<string, unknown> & { text?: string; thought?: boolean };
export type PedacoGemini = {
  candidates?: Array<{ content?: { role?: string; parts?: Parte[] }; finishReason?: string; index?: number }>;
  usageMetadata?: unknown;
  modelVersion?: string;
  responseId?: string;
};

const FIM_DE_EVENTO = /\r?\n\r?\n/;

/** Os objetos de um trecho de SSE (eventos completos); o que sobrar sem fechar volta em `resto`. */
function lerEventos(texto: string, final: boolean): { pedacos: PedacoGemini[]; resto: string } {
  const blocos = texto.split(FIM_DE_EVENTO);
  const resto = final ? '' : (blocos.pop() ?? '');
  const pedacos: PedacoGemini[] = [];
  for (const bloco of blocos) {
    const dados = bloco
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).replace(/^ /, ''))
      .join('\n')
      .trim();
    if (!dados || dados === '[DONE]') continue;
    try {
      const obj = JSON.parse(dados) as { response?: PedacoGemini } & PedacoGemini;
      pedacos.push(obj.response && typeof obj.response === 'object' ? obj.response : obj);
    } catch {
      // linha que não é JSON (comentário do provedor, lixo): o cliente Gemini não saberia ler
    }
  }
  return { pedacos, resto };
}

/** SSE Antigravity → SSE Gemini: tira o envelope `response` e descarta o que o SDK do Google não lê. */
export function desembrulharSseGemini(corpo: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const decodificar = new TextDecoder();
  const codificar = new TextEncoder();
  let buffer = '';
  const emitir = (pedacos: PedacoGemini[], controle: TransformStreamDefaultController<Uint8Array>) => {
    for (const p of pedacos) controle.enqueue(codificar.encode(`data: ${JSON.stringify(p)}\n\n`));
  };
  return corpo.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(trecho, controle) {
        const { pedacos, resto } = lerEventos(buffer + decodificar.decode(trecho, { stream: true }), false);
        buffer = resto;
        emitir(pedacos, controle);
      },
      flush(controle) {
        emitir(lerEventos(buffer + decodificar.decode(), true).pedacos, controle);
      },
    }),
  );
}

/** Os pedaços de um stream Gemini num GenerateContentResponse só (o `generateContent` sem stream). */
export function juntarPedacosGemini(pedacos: PedacoGemini[]): PedacoGemini {
  const partes: Parte[] = [];
  let fim: string | undefined;
  let uso: unknown;
  let versao: string | undefined;
  let id: string | undefined;
  const soTexto = (p: Parte) => typeof p.text === 'string' && Object.keys(p).every((k) => k === 'text' || k === 'thought');
  for (const p of pedacos) {
    versao ??= p.modelVersion;
    id ??= p.responseId;
    if (p.usageMetadata) uso = p.usageMetadata;
    const candidato = p.candidates?.[0];
    if (candidato?.finishReason) fim = candidato.finishReason;
    for (const parte of candidato?.content?.parts ?? []) {
      const ultima = partes.at(-1);
      // Texto seguido de texto (do mesmo tipo: pensamento ou resposta) vira uma parte só, como a API do Google devolve.
      if (ultima && soTexto(ultima) && soTexto(parte) && !!ultima.thought === !!parte.thought) ultima.text = `${ultima.text ?? ''}${parte.text ?? ''}`;
      else partes.push({ ...parte });
    }
  }
  return {
    candidates: [{ content: { role: 'model', parts: partes }, finishReason: fim ?? 'STOP', index: 0 }],
    ...(uso ? { usageMetadata: uso } : {}),
    ...(versao ? { modelVersion: versao } : {}),
    ...(id ? { responseId: id } : {}),
  };
}

/** Lê o SSE Antigravity inteiro e devolve a resposta Gemini sem stream. */
export async function juntarSseGemini(corpo: ReadableStream<Uint8Array>): Promise<PedacoGemini> {
  return juntarPedacosGemini(lerEventos(await new Response(corpo).text(), true).pedacos);
}
