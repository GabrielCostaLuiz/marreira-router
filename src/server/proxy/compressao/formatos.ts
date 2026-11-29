// Os formatos de pedido que o compressor sabe ler (os valores de `FORMATS` do motor). Gemini fica para depois: entra no
// motor como Antigravity, com outro desenho de ferramenta.
export const FORMATOS_LIDOS = ['claude', 'openai', 'openai-responses'] as const;
export type FormatoLido = (typeof FORMATOS_LIDOS)[number];
