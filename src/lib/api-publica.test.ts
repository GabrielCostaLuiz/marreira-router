// A tela de Endpoint só lista o que existe: cada rota tem o route handler em src/app/api, e cada cabeçalho de pedido é
// lido pelo proxy. Cabeçalho novo no proxy sem linha aqui também reprova (a lista não fica para trás).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cabecalhosDaApi, rotasDaApi } from './api-publica';

const ROTAS_DA_API = rotasDaApi('pt-BR');
const CABECALHOS_DA_API = cabecalhosDaApi('pt-BR');

const RAIZ = join(__dirname, '..');

function arquivosDe(pasta: string): string[] {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? arquivosDe(join(pasta, e.name)) : e.name.endsWith('.ts') && !e.name.includes('.test.') ? [join(pasta, e.name)] : []));
}

const codigoDoProxy = [...arquivosDe(join(RAIZ, 'server', 'proxy')), ...arquivosDe(join(RAIZ, 'app', 'api', 'v1'))].map((f) => readFileSync(f, 'utf8')).join('\n');

describe('API pública da tela de Endpoint', () => {
  it('cada rota listada tem o route handler', () => {
    for (const r of ROTAS_DA_API) expect(existsSync(join(RAIZ, 'app', 'api', r.arquivo, 'route.ts')), r.caminho).toBe(true);
  });

  it('cada cabeçalho de pedido listado é lido pelo proxy, e todo x-mr-* lido pelo proxy está listado', () => {
    const lidos = new Set([...codigoDoProxy.matchAll(/headers\.get\('(x-mr-[a-z-]+)'\)/g)].map((m) => m[1]));
    const listados = new Set(CABECALHOS_DA_API.filter((c) => c.sentido === 'pedido').map((c) => c.nome.toLowerCase()));
    expect([...listados].sort()).toEqual([...lidos].sort());
  });

  it('cada cabeçalho de resposta listado é devolvido pelo proxy', () => {
    for (const c of CABECALHOS_DA_API.filter((x) => x.sentido === 'resposta')) expect(codigoDoProxy, c.nome).toContain(`'${c.nome}'`);
  });
});
