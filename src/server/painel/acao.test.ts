// A recusa leva código, não texto: a `message` fica em português (log e testes), e o `executar` monta o que a pessoa lê
// no idioma do pedido.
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

  it('em texto solto (o que ainda não migrou): sem código, com o texto como veio', () => {
    expect(new Recusa('Não deu.', 'Título')).toMatchObject({ codigo: null, message: 'Não deu.', titulo: 'Título' });
    // Texto igual ao nome de um método de objeto não vira código.
    expect(new Recusa('constructor').codigo).toBeNull();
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

  it('recusa em texto solto volta como veio, sem código', async () => {
    pedido.idioma = 'en';
    const r = await executar('painel.ver', async () => {
      throw new Recusa('Ainda em português.', 'Antiga');
    });
    expect(r).toEqual({ ok: false, titulo: 'Antiga', mensagem: 'Ainda em português.' });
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
