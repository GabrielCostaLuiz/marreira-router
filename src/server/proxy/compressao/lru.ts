// O resultado das etapas por bloco, para não refazer a conversa inteira a cada turno. É só otimização: com o cache vazio
// ou cheio, o resultado é o mesmo. Limitado por bytes, com o menos usado saindo primeiro.
import { hash } from 'node:crypto';
import { unicoNoProcesso } from '@/server/unico';
import type { Etapa } from './etapas';

/** O bloco comprimido e quanto cada etapa tirou. Null = nenhuma etapa encolheu o bloco. */
export type BlocoComprimido = { texto: string; etapas: Array<[Etapa, number]> } | null;

export const LIMITE_EM_BYTES = 24 * 1024 * 1024;
/** Chave, nó do mapa e objeto, por entrada. */
const FIXO = 200;

const estado = unicoNoProcesso('compressao-lru', () => ({ mapa: new Map<string, BlocoComprimido>(), bytes: 0 }));

const tamanho = (b: BlocoComprimido) => FIXO + (b ? b.texto.length * 2 : 0);

// O texto vai direto ao hash: colado ao prefixo, cada bloco seria copiado inteiro só para isso.
export const chaveDoBloco = (prefixo: string, texto: string) => `${prefixo}|${hash('sha256', texto, 'base64')}`;

export function lerDoCache(chave: string): BlocoComprimido | undefined {
  const valor = estado.mapa.get(chave);
  if (valor === undefined) return undefined;
  // Volta para o fim da fila: a ordem do Map é a do uso.
  estado.mapa.delete(chave);
  estado.mapa.set(chave, valor);
  return valor;
}

export function guardarNoCache(chave: string, valor: BlocoComprimido): void {
  const antigo = estado.mapa.get(chave);
  if (antigo !== undefined) estado.bytes -= tamanho(antigo);
  estado.mapa.delete(chave);
  if (tamanho(valor) > LIMITE_EM_BYTES / 4) return;
  estado.mapa.set(chave, valor);
  estado.bytes += tamanho(valor);
  for (const [k, v] of estado.mapa) {
    if (estado.bytes <= LIMITE_EM_BYTES) break;
    estado.mapa.delete(k);
    estado.bytes -= tamanho(v);
  }
}

export function esvaziarCache(): void {
  estado.mapa.clear();
  estado.bytes = 0;
}

export const bytesNoCache = () => estado.bytes;
