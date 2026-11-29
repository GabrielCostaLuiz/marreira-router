// Guard: toda ação que o servidor grava no registro de auditoria tem rótulo (o inglês é cobrado pelo tipo). Ação nova sem rótulo apareceria
// na tela pelo código (`conta.algo`); este teste falha antes disso.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PERMISSOES } from '@/server/auth/papeis';
import { ASSUNTOS_DA_AUDITORIA, diferencas, rotuloDaAcao } from './auditoria-texto';

const PREFIXOS = Object.values(ASSUNTOS_DA_AUDITORIA).flatMap((prefixos) => prefixos.map((p) => p.slice(0, -1)));
const escapar = (p: string) => p.replace(/[-.]/g, (c) => `\\${c}`);
const ACAO = new RegExp("'((?:" + PREFIXOS.map(escapar).join('|') + ")\\.[a-z0-9-]+)'", 'g');

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((n) => {
    const p = join(pasta, n);
    if (statSync(p).isDirectory()) return arquivos(p);
    return /\.ts$/.test(n) && !/\.test\.ts$/.test(n) ? [p] : [];
  });
}

describe('rótulos da auditoria', () => {
  it('toda ação gravada pelo servidor tem rótulo e cai num assunto do filtro', () => {
    const acoes = new Set(arquivos(join(process.cwd(), 'src', 'server')).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(ACAO)].map((m) => m[1]!)));
    expect(acoes.size).toBeGreaterThan(40);
    // Nome de permissão tem o mesmo formato (`configuracoes.editar`) e não é ação.
    const semRotulo = [...acoes].filter((a) => !(PERMISSOES as readonly string[]).includes(a) && rotuloDaAcao(a, 'pt-BR') === a);
    expect(semRotulo).toEqual([]);
  });

  it('o rótulo sai no idioma pedido; ação desconhecida sai pelo código', () => {
    expect(rotuloDaAcao('conta.pausada', 'pt-BR')).toBe('Pausou uma conta');
    expect(rotuloDaAcao('conta.pausada', 'en')).toBe('Paused an account');
    for (const acao of ['conta.algo-novo', 'constructor']) expect(rotuloDaAcao(acao, 'en')).toBe(acao);
  });

  it('diferenças: só o que mudou, com valor ausente como travessão', () => {
    expect(diferencas({ status: 'ok', erro: null, peso: 1 }, { status: 'paused', erro: null })).toEqual([
      { campo: 'status', antes: 'ok', depois: 'paused' },
      { campo: 'peso', antes: '1', depois: '—' },
    ]);
    expect(diferencas(null, { nome: 'x' })).toEqual([{ campo: 'nome', antes: '—', depois: 'x' }]);
  });
});
