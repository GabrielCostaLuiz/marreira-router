// Geração das chaves de API do roteador. Formato: `mr_live_` + 32 caracteres base62 (~190 bits de entropia).
// O valor aparece UMA vez, na criação; o banco guarda só o hash (`cofre().hashDaChaveDeApi`), o prefixo e os 4 finais.
import { randomBytes } from 'node:crypto';

export const PREFIXO_DA_CHAVE = 'mr_live_';
const ALFABETO = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const TAMANHO = 32;
/** Quantos caracteres depois do `mr_live_` aparecem no painel para identificar a chave. */
const VISIVEIS = 3;

/** Base62 sem viés: descarta bytes ≥ 248 (o maior múltiplo de 62 que cabe num byte) em vez de usar módulo direto. */
function base62(tamanho: number): string {
  let saida = '';
  while (saida.length < tamanho) {
    for (const byte of randomBytes(tamanho * 2)) {
      if (byte >= 248) continue;
      saida += ALFABETO[byte % 62];
      if (saida.length === tamanho) break;
    }
  }
  return saida;
}

export type ChaveGerada = {
  /** O valor completo: mostrado uma vez e nunca guardado. */
  valor: string;
  /** `mr_live_4Qx`: identifica a chave no painel. */
  prefixo: string;
  ultimos4: string;
};

export function gerarChaveDeApi(): ChaveGerada {
  const valor = PREFIXO_DA_CHAVE + base62(TAMANHO);
  return { valor, prefixo: valor.slice(0, PREFIXO_DA_CHAVE.length + VISIVEIS), ultimos4: valor.slice(-4) };
}

/** Formato de chave do roteador? (filtro barato antes de calcular hash e consultar o banco) */
export function pareceChaveDeApi(valor: string | null | undefined): valor is string {
  return typeof valor === 'string' && valor.length === PREFIXO_DA_CHAVE.length + TAMANHO && valor.startsWith(PREFIXO_DA_CHAVE) && /^[0-9A-Za-z]+$/.test(valor.slice(PREFIXO_DA_CHAVE.length));
}
