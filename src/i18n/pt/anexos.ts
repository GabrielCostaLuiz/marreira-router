// O que um modelo recebe de anexo num provedor: os indicadores da tela Modelos e do cartão de modelos do provedor.
export const anexos = {
  tipo: { imagem: 'Imagem', pdf: 'PDF', audio: 'Áudio' },
  /** No meio de uma frase: "recebe imagem, PDF". */
  noMeio: { imagem: 'imagem', pdf: 'PDF', audio: 'áudio' },
  formato: { chat_completions: 'Chat Completions', responses: 'Responses', messages: 'Anthropic', gemini: 'Gemini' },
  /** A dica de cada indicador: "PDF: chega por Chat Completions, Anthropic". */
  chegaPor: (tipo: string, formatos: string) => `${tipo}: chega por ${formatos}`,
  recebe: (lista: string) => `recebe ${lista}`,
  soPor: (tipo: string, formatos: string) => `${tipo} só por ${formatos}`,
  soTexto: 'só texto',
};

export type TextosDosAnexos = typeof anexos;
