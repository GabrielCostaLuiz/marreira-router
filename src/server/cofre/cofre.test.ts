import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { Cofre, type RepositorioDeChavesDeDados } from './index';

function repositorioEmMemoria() {
  const linhas: Array<{ id: number; wrapped: Buffer; aposentada: boolean }> = [];
  let criacoes = 0;
  const repo: RepositorioDeChavesDeDados = {
    async ativa() {
      const l = [...linhas].reverse().find((x) => !x.aposentada);
      return l ? { id: l.id, wrapped: l.wrapped } : null;
    },
    async porId(id) {
      const l = linhas.find((x) => x.id === id);
      return l ? { id: l.id, wrapped: l.wrapped } : null;
    },
    async criar(wrapped) {
      criacoes += 1;
      const id = linhas.length + 1;
      linhas.push({ id, wrapped, aposentada: false });
      return { id };
    },
    async aposentar(id) {
      const l = linhas.find((x) => x.id === id);
      if (l) l.aposentada = true;
    },
  };
  return { repo, linhas, criacoes: () => criacoes };
}

const credencial = { accessToken: 'tok_secreto', refreshToken: 'ref_secreto', providerSpecificData: { projectId: 'p1' } };

describe('Cofre', () => {
  it('cifra e decifra a credencial de uma conta, criando a chave de dados no primeiro uso', async () => {
    const { repo, linhas } = repositorioEmMemoria();
    const cofre = new Cofre(randomBytes(32), repo);
    const { dados, dataKeyId } = await cofre.cifrarCredencial('conta-1', credencial);
    expect(linhas).toHaveLength(1);
    expect(dados.includes(Buffer.from('tok_secreto'))).toBe(false);
    expect(await cofre.decifrarCredencial('conta-1', dados, dataKeyId)).toEqual(credencial);
  });

  it('a chave de dados é guardada embrulhada (nunca em claro no repositório)', async () => {
    const { repo, linhas } = repositorioEmMemoria();
    const cofre = new Cofre(randomBytes(32), repo);
    await cofre.cifrarCredencial('conta-1', credencial);
    expect(linhas[0]?.wrapped.length).toBeGreaterThan(32);
  });

  it('cifragens concorrentes no primeiro uso criam UMA chave de dados', async () => {
    const { repo, criacoes } = repositorioEmMemoria();
    const cofre = new Cofre(randomBytes(32), repo);
    await Promise.all(Array.from({ length: 10 }, (_, i) => cofre.cifrarCredencial(`conta-${i}`, credencial)));
    expect(criacoes()).toBe(1);
  });

  it('outro processo com a mesma chave mestra decifra (a chave de dados vem do repositório)', async () => {
    const mestra = randomBytes(32);
    const { repo } = repositorioEmMemoria();
    const { dados, dataKeyId } = await new Cofre(mestra, repo).cifrarCredencial('conta-1', credencial);
    expect(await new Cofre(mestra, repo).decifrarCredencial('conta-1', dados, dataKeyId)).toEqual(credencial);
  });

  it('chave mestra errada não decifra', async () => {
    const { repo } = repositorioEmMemoria();
    const { dados, dataKeyId } = await new Cofre(randomBytes(32), repo).cifrarCredencial('conta-1', credencial);
    await expect(new Cofre(randomBytes(32), repo).decifrarCredencial('conta-1', dados, dataKeyId)).rejects.toThrow();
  });

  it('credencial de uma conta não decifra como se fosse de outra', async () => {
    const { repo } = repositorioEmMemoria();
    const cofre = new Cofre(randomBytes(32), repo);
    const { dados, dataKeyId } = await cofre.cifrarCredencial('conta-1', credencial);
    await expect(cofre.decifrarCredencial('conta-2', dados, dataKeyId)).rejects.toThrow(/não conferem/);
  });

  it('rotação: novas cifragens usam a chave nova e as antigas continuam abrindo', async () => {
    const { repo } = repositorioEmMemoria();
    const cofre = new Cofre(randomBytes(32), repo);
    const antiga = await cofre.cifrarCredencial('conta-1', credencial);
    const idNovo = await cofre.rotacionarChaveDeDados();
    const nova = await cofre.cifrarCredencial('conta-2', credencial);
    expect(nova.dataKeyId).toBe(idNovo);
    expect(nova.dataKeyId).not.toBe(antiga.dataKeyId);
    expect(await cofre.decifrarCredencial('conta-1', antiga.dados, antiga.dataKeyId)).toEqual(credencial);
  });

  it('chave de dados inexistente falha com mensagem clara', async () => {
    const { repo } = repositorioEmMemoria();
    const cofre = new Cofre(randomBytes(32), repo);
    await expect(cofre.decifrarCredencial('conta-1', Buffer.from([1]), 99)).rejects.toThrow(/Chave de dados 99 não existe/);
  });

  it('hash da chave de API: determinístico por chave mestra, diferente entre instâncias', () => {
    const { repo } = repositorioEmMemoria();
    const mestra = randomBytes(32);
    expect(new Cofre(mestra, repo).hashDaChaveDeApi('mr_live_abc')).toBe(new Cofre(mestra, repo).hashDaChaveDeApi('mr_live_abc'));
    expect(new Cofre(randomBytes(32), repo).hashDaChaveDeApi('mr_live_abc')).not.toBe(new Cofre(mestra, repo).hashDaChaveDeApi('mr_live_abc'));
  });
});
