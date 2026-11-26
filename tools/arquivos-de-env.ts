// Lê `.env.local` e `.env` da raiz SEM sobrescrever o que já veio do ambiente (o ambiente sempre vence).
// Usado pelo `prisma.config.ts` (o CLI do Prisma 7 não carrega `.env` sozinho) e pelo `vitest.config.ts`.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

const ARQUIVOS = ['.env.local', '.env'];

export function lerArquivosDeEnv(raiz: string): Record<string, string> {
  const valores: Record<string, string> = {};
  for (const nome of ARQUIVOS) {
    const caminho = join(raiz, nome);
    if (!existsSync(caminho)) continue;
    const lidos = parseEnv(readFileSync(caminho, 'utf8'));
    for (const [chave, valor] of Object.entries(lidos)) {
      // o primeiro arquivo da lista vence (`.env.local` antes de `.env`)
      if (valor !== undefined && !(chave in valores)) valores[chave] = valor;
    }
  }
  return valores;
}

export function carregarArquivosDeEnv(raiz: string): void {
  for (const [chave, valor] of Object.entries(lerArquivosDeEnv(raiz))) {
    if (process.env[chave] === undefined) process.env[chave] = valor;
  }
}
