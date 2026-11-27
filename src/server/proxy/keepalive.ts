// Keep-alive do stream SSE. Modelos de raciocínio passam minutos pensando sem emitir evento; o Claude Code derruba o
// stream depois de 180 s de silêncio (e o 9router não manda nada nesse tempo). Aqui, a cada `intervaloMs` sem bytes,
// entra um `event: ping` (formato Anthropic, que o SDK ignora) ou um comentário SSE (OpenAI/Responses). No formato
// Gemini, nada: o SDK do Google lê o stream com `/^data: …/` e um comentário no começo do buffer travaria a leitura.
//
// Só entra ENTRE eventos: se o último pedaço não terminou numa fronteira de evento (`\n\n`), o ping espera, para
// nunca cortar um evento ao meio. Cancelar o stream (cliente fechou) cancela a leitura do motor, que aborta o upstream.
const PING_ANTHROPIC = new TextEncoder().encode('event: ping\ndata: {"type":"ping"}\n\n');
const PING_COMENTARIO = new TextEncoder().encode(': keep-alive\n\n');

export type FimDoStream = { motivo: 'fim' | 'cancelado' | 'erro'; bytes: number; primeiroByteEm: number | null };

export function comKeepAlive(
  corpo: ReadableStream<Uint8Array>,
  opcoes: { intervaloMs: number; formato: 'anthropic' | 'comentario' | 'nenhum'; aoTerminar?: (fim: FimDoStream) => void; agora?: () => number },
): ReadableStream<Uint8Array> {
  const agora = opcoes.agora ?? Date.now;
  const ping = opcoes.formato === 'anthropic' ? PING_ANTHROPIC : PING_COMENTARIO;
  const leitor = corpo.getReader();
  let ultimoEnvio = agora();
  let naFronteira = true;
  // Os dois últimos bytes enviados, através dos pedaços: o tradutor do motor às vezes manda o `\n\n` do fim do evento
  // num pedaço separado, de 1 byte.
  let penultimo = 10;
  let ultimo = 10;
  let bytes = 0;
  let primeiroByteEm: number | null = null;
  let relogio: ReturnType<typeof setInterval> | null = null;
  let terminado = false;

  const terminar = (motivo: FimDoStream['motivo']) => {
    if (terminado) return;
    terminado = true;
    if (relogio) clearInterval(relogio);
    opcoes.aoTerminar?.({ motivo, bytes, primeiroByteEm });
  };

  return new ReadableStream<Uint8Array>({
    start(controle) {
      if (opcoes.formato === 'nenhum') return;
      relogio = setInterval(() => {
        if (terminado || !naFronteira || agora() - ultimoEnvio < opcoes.intervaloMs) return;
        try {
          controle.enqueue(ping);
          ultimoEnvio = agora();
        } catch {
          // o stream já fechou entre o teste e o envio
        }
      }, Math.max(250, Math.min(1_000, opcoes.intervaloMs / 4)));
    },
    async pull(controle) {
      try {
        const { done, value } = await leitor.read();
        if (done) {
          controle.close();
          terminar('fim');
          return;
        }
        if (value?.length) {
          primeiroByteEm ??= agora();
          bytes += value.length;
          ultimoEnvio = agora();
          penultimo = value.length >= 2 ? (value[value.length - 2] as number) : ultimo;
          ultimo = value[value.length - 1] as number;
          naFronteira = penultimo === 10 && ultimo === 10;
          controle.enqueue(value);
        }
      } catch (erro) {
        terminar('erro');
        controle.error(erro);
      }
    },
    async cancel(motivo) {
      terminar('cancelado');
      await leitor.cancel(motivo);
    },
  });
}
