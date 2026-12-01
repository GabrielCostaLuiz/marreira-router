import type { TextosDosAnexos } from '../pt/anexos';

export const anexos = {
  tipo: { imagem: 'Image', pdf: 'PDF', audio: 'Audio' },
  noMeio: { imagem: 'images', pdf: 'PDF', audio: 'audio' },
  formato: { chat_completions: 'Chat Completions', responses: 'Responses', messages: 'Anthropic', gemini: 'Gemini' },
  chegaPor: (tipo, formatos) => `${tipo}: arrives through ${formatos}`,
  recebe: (lista) => `receives ${lista}`,
  soPor: (tipo, formatos) => `${tipo} only through ${formatos}`,
  soTexto: 'text only',
} satisfies TextosDosAnexos;
