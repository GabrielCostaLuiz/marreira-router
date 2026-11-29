// O tamanho do pedido, numa passada só: quantos caracteres de TEXTO e quantas mídias. É a base da estimativa de tokens (que
// decide se o pedido cabe no contexto do modelo) e da conta do compressor. Imagem, áudio e PDF em base64 não são texto:
// contados por caractere, um print de 600 KB virava 200 mil "tokens" e o pedido ficava sem conta na rota.

export type Tamanho = { caracteres: number; midias: number };

/**
 * Tokens de uma mídia na estimativa: o teto de uma imagem grande na Anthropic. PDF e áudio passam disso; errar para menos
 * deixa o provedor decidir, e errar para mais recusaria um pedido que caberia.
 */
export const TOKENS_POR_MIDIA = 1_600;

const TIPO_DE_MIDIA = new Set(['image', 'image_url', 'input_image', 'document', 'file', 'input_file', 'input_audio', 'audio', 'video_url']);
/** Campos em que os formatos põem base64 (mídia, raciocínio cifrado, assinatura). */
const CAMPO_BINARIO = new Set(['data', 'url', 'image_url', 'file_data', 'fileData', 'encrypted_content', 'signature', 'thoughtSignature', 'thought_signature']);
const BASE64 = /^[A-Za-z0-9+/_=-]{100}/;

const ehBinario = (campo: string, valor: string) => CAMPO_BINARIO.has(campo) && (valor.startsWith('data:') || BASE64.test(valor));

export function medirCorpo(corpo: unknown): Tamanho {
  let caracteres = 0;
  let midias = 0;
  const pilha: unknown[] = [corpo];
  while (pilha.length) {
    const no = pilha.pop();
    if (typeof no === 'string') caracteres += no.length;
    else if (Array.isArray(no)) for (const item of no) pilha.push(item);
    else if (typeof no === 'object' && no !== null) {
      const objeto = no as Record<string, unknown>;
      if ((typeof objeto.type === 'string' && TIPO_DE_MIDIA.has(objeto.type)) || 'inlineData' in objeto || 'inline_data' in objeto) midias += 1;
      for (const campo of Object.keys(objeto)) {
        const valor = objeto[campo];
        if (typeof valor !== 'string') pilha.push(valor);
        else if (ehBinario(campo, valor)) continue;
        else caracteres += valor.length;
        caracteres += campo.length;
      }
    } else if (no !== null && no !== undefined) caracteres += 4;
  }
  return { caracteres, midias };
}

/** ~4 caracteres por token, a regra de bolso comum aos tokenizadores. */
export const tokensEstimados = ({ caracteres, midias }: Tamanho): number => Math.ceil(caracteres / 4) + midias * TOKENS_POR_MIDIA;
