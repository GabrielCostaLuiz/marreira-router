// Adaptador de `@/lib/dataDir.js` do 9router: a pasta de dados do motor (catálogo de modelos sobrescrito, runtime de
// navegador, perfis). É a pasta do MARREIRA ROUTER, nunca a do 9router instalado na máquina (`%APPDATA%\9router` ou
// `~/.9router`): rodando lado a lado, o motor não pode escrever na pasta do outro.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function getDataDir(): string {
  const pasta = process.env.MR_DATA_DIR || join(process.cwd(), 'data');
  mkdirSync(pasta, { recursive: true });
  return pasta;
}

export const DATA_DIR = getDataDir();

// O `utils/writableDataDir.js` do motor lê `process.env.DATA_DIR` direto e cai em `~/.9router` quando ela falta.
process.env.DATA_DIR = DATA_DIR;

// Worker da prova de trabalho do DeepSeek Web: o motor procura em `<cwd>/open-sse/lib/`, mas aqui o open-sse mora em
// `vendor/9router/` (vendor/patches/003 torna o caminho configurável). Na imagem de produção o Dockerfile copia o
// arquivo para o mesmo caminho relativo.
process.env.DEEPSEEK_POW_WORKER_PATH ||= join(process.cwd(), 'vendor', '9router', 'open-sse', 'lib', 'deepseek-pow-worker.mjs');
