// Anexos por provedor+modelo, a parte que o navegador usa (puro). Quem decide o que chega é o servidor
// (`src/upstream/anexos.ts`).
import type { AnexosAceitos } from '@/server/anexos';

export const TIPOS_DE_ANEXO = ['imagem', 'pdf', 'audio'] as const;

/** Por quantos formatos de API cada anexo pode chegar no máximo: o formato da Anthropic não tem bloco de áudio. */
export const MAXIMO_DE_FORMATOS = { imagem: 4, pdf: 4, audio: 3 } as const;

/** Os anexos que chegam por algum formato de API, na ordem em que a tela os mostra. */
export const anexosQueChegam = (a: AnexosAceitos) => TIPOS_DE_ANEXO.filter((t) => a[t].length > 0);
