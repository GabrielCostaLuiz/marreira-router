// A recusa leva código, não texto: a `message` fica em português (log e testes), e o `executar` monta o que a pessoa lê
// no idioma do pedido.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { recusas as en } from '@/i18n/en/recusas';
import { recusas as pt } from '@/i18n/pt/recusas';

const pedido = vi.hoisted(() => ({ idioma: 'pt-BR', usuario: { id: 'u1', nome: 'Ana', email: 'ana@exemplo.com', papel: 'owner' } as { papel: string } | null }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'accept-language': pedido.idioma }),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock('@/server/auth/sessao', () => ({ sessaoAtual: async () => pedido.usuario }));

const { executar, Recusa, textoDaRecusa } = await import('./acao');

beforeEach(() => {
  pedido.idioma = 'pt-BR';
  pedido.usuario = { id: 'u1', nome: 'Ana', email: 'ana@exemplo.com', papel: 'owner' } as { papel: string };
});

describe('Recusa', () => {
  it('com código: a message é o texto em português, e o código e os parâmetros seguem juntos', () => {
    const simples = new Recusa('poolNaoExiste');
    expect(simples).toMatchObject({ codigo: 'poolNaoExiste', message: 'Este pool não existe mais.', titulo: 'Pool não encontrado', parametros: undefined });
    const comDados = new Recusa('poolEmUso', { combos: ['dev'], virtuais: [], chaves: ['notebook'] });
    expect(comDados.message).toBe('O pool é usado por: combo dev; chave "notebook". Tire o pool de lá antes de excluir.');
    expect(comDados.parametros).toEqual({ combos: ['dev'], virtuais: [], chaves: ['notebook'] });
    expect(comDados).toBeInstanceOf(Error);
  });

  it('o mesmo código vira texto em cada idioma', () => {
    const dados = { combos: ['dev'], virtuais: ['mr/opus'], chaves: [] };
    expect(textoDaRecusa(pt, 'poolEmUso', dados).mensagem).toContain('combo dev; modelo virtual mr/opus');
    expect(textoDaRecusa(en, 'poolEmUso', dados)).toEqual({ titulo: 'This pool is in use', mensagem: 'The pool is used by: combo dev; virtual model mr/opus. Take the pool out of there before deleting it.' });
  });
});

describe('executar', () => {
  it('devolve o que a ação devolveu', async () => {
    expect(await executar('painel.ver', async (ator) => `feito por ${ator.nome}`)).toEqual({ ok: true, dados: 'feito por Ana' });
  });

  it('recusa com código sai no idioma de quem pediu, com o código junto', async () => {
    const falhar = async () => {
      throw new Recusa('poolNaoExiste');
    };
    expect(await executar('painel.ver', falhar)).toEqual({ ok: false, codigo: 'poolNaoExiste', titulo: 'Pool não encontrado', mensagem: 'Este pool não existe mais.' });
    pedido.idioma = 'en-US,en;q=0.9';
    expect(await executar('painel.ver', falhar)).toEqual({ ok: false, codigo: 'poolNaoExiste', titulo: 'Pool not found', mensagem: 'This pool no longer exists.' });
  });

  it('recusa com dados leva os dados à frase do idioma', async () => {
    pedido.idioma = 'en';
    const r = await executar('painel.ver', async () => {
      throw new Recusa('comboComEstagioSemConta', { problemas: [{ estagio: 2, problema: 'ninguemServe', modelo: 'glm-4.6' }] });
    });
    expect(r).toEqual({ ok: false, codigo: 'comboComEstagioSemConta', titulo: 'A stage has no valid account', mensagem: 'Change the model or the target: stage 2: no account in the target serves glm-4.6.' });
  });

  it('sem sessão, sem permissão e erro inesperado: recusas do próprio executor, traduzidas', async () => {
    pedido.idioma = 'en';
    expect(await executar('painel.ver', async () => {
      throw new Error('quebrou por dentro');
    })).toEqual({ ok: false, codigo: 'falhaInterna', titulo: 'Could not complete', mensagem: 'Internal failure. The detail is in the server log.' });
    pedido.usuario = { papel: 'viewer' };
    expect(await executar('roteamento.editar', async () => 1)).toMatchObject({ ok: false, codigo: 'semPermissao', titulo: 'No permission' });
    pedido.usuario = null;
    expect(await executar('painel.ver', async () => 1)).toMatchObject({ ok: false, codigo: 'sessaoEncerrada', titulo: 'Session ended' });
  });

  it('restrição do banco vira a recusa que a explica', async () => {
    const r = await executar('painel.ver', async () => {
      throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
    });
    expect(r).toMatchObject({ ok: false, codigo: 'bancoJaExiste', titulo: 'Já existe' });
  });
});

describe('as recusas do código-fonte', () => {
  const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
  const fontes = (pasta: string): string[] =>
    readdirSync(pasta).flatMap((nome) => {
      const caminho = join(pasta, nome);
      if (statSync(caminho).isDirectory()) return nome === 'generated' || nome === 'i18n' ? [] : fontes(caminho);
      return /\.tsx?$/.test(nome) && !/\.test\.tsx?$/.test(nome) ? [caminho] : [];
    });
  const texto = fontes(RAIZ)
    .map((caminho) => readFileSync(caminho, 'utf8'))
    .join('\n');

  it('toda recusa lançada leva um código do dicionário (nunca texto montado no servidor)', () => {
    const lancadas = [...texto.matchAll(/new Recusa\(([^)]*)/g)].map((m) => m[1] ?? '');
    expect(lancadas.length).toBeGreaterThan(50);
    const citados = lancadas.flatMap((argumentos) => [...argumentos.split(',')[0]!.matchAll(/'([^']*)'/g)].map((m) => m[1] ?? ''));
    expect(citados.filter((codigo) => !Object.hasOwn(pt, codigo))).toEqual([]);
    // Crase no primeiro argumento é frase montada na hora.
    expect(lancadas.filter((argumentos) => argumentos.trimStart().startsWith('`'))).toEqual([]);
  });

  it('todo código do dicionário é usado por alguém', () => {
    expect(Object.keys(pt).filter((codigo) => !texto.includes(`'${codigo}'`))).toEqual([]);
  });

  it('os dois idiomas respondem a todo código, com título quando o português tem', () => {
    for (const codigo of Object.keys(pt) as Array<keyof typeof pt>) {
      expect(Boolean((en[codigo] as { titulo?: string }).titulo), codigo).toBe(Boolean((pt[codigo] as { titulo?: string }).titulo));
    }
  });
});
