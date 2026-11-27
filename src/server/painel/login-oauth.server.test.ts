// Login das assinaturas: do começo ao cofre, no banco de teste. Só as quatro chamadas ao motor do 9router (que iriam
// ao provedor de verdade) são trocadas por dublês; tudo o mais é o caminho real.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import type { Ator } from './acao';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');
process.env.MR_URL_PUBLICA = 'http://localhost:20140';

const motor = vi.hoisted(() => ({
  prepararLoginNoNavegador: vi.fn(),
  trocarCodigoPorToken: vi.fn(),
  pedirCodigoDeDispositivo: vi.fn(),
  consultarDispositivo: vi.fn(),
}));
vi.mock('@/upstream', async (original) => ({ ...(await original<typeof import('@/upstream')>()), ...motor }));

const { comecarLogin, concluirComEndereco, concluirPeloRetorno, consultarLogin, credencialDoLogin, lerRetorno } = await import('./login-oauth');
const { getExecutor, retornoDoLogin } = await import('@/upstream');

let logins = 0;
/** O state do último login começado (único por login, como o do motor). */
const st = () => `st-${logins}`;

const dono: Ator = { id: 'dono', nome: 'Paulo', email: 'dono@exemplo.com', papel: 'owner', doisFatores: true, ip: '127.0.0.1' };
const outro: Ator = { ...dono, id: 'outro', nome: 'Ana' };
const tokens = { accessToken: 'at-1', refreshToken: 'rt-1', expiresIn: 3600, email: 'paulo.marreira@exemplo.com' };

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey", "Provider", "AuditLog" RESTART IDENTITY CASCADE');
});

beforeEach(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "Provider" RESTART IDENTITY CASCADE');
  vi.clearAllMocks();
  motor.prepararLoginNoNavegador.mockImplementation(async (_id: string, retorno: string) => ({ url: 'https://claude.ai/oauth/authorize?x=1', state: `st-${++logins}`, codeVerifier: 'cv-1', retorno }));
  motor.trocarCodigoPorToken.mockResolvedValue(tokens);
});

afterAll(async () => {
  await db().$disconnect();
});

async function credencialGravada(contaId: string) {
  const c = await db().account.findUniqueOrThrow({ where: { id: contaId } });
  return { conta: c, credencial: await cofre().decifrarCredencial<Record<string, unknown>>(contaId, c.credentials, c.dataKeyId) };
}

describe('retorno do login (onde o provedor devolve o navegador)', () => {
  it('painel local: o retorno cai na rota /callback do próprio painel; num servidor, na porta do endereço público', () => {
    expect(retornoDoLogin('claude', 'http://localhost:20140')).toBe('http://localhost:20140/callback');
    expect(retornoDoLogin('claude', 'https://router.exemplo.com.br')).toBe('http://localhost:443/callback');
    expect(retornoDoLogin('codex', 'https://router.exemplo.com.br')).toBe('http://localhost:1455/auth/callback');
  });

  it('lê código e state do endereço colado, do código puro e do erro', () => {
    expect(lerRetorno('http://localhost:443/callback?code=abc&state=st-1')).toEqual({ codigo: 'abc', state: 'st-1', erro: null });
    expect(lerRetorno('abc#st-1')).toEqual({ codigo: 'abc', state: 'st-1', erro: null });
    expect(lerRetorno('http://localhost/callback?error=access_denied').erro).toBe('access_denied');
    expect(lerRetorno('   ').codigo).toBeNull();
  });
});

describe('login pelo navegador', () => {
  it('conta nova: cria o provedor do catálogo e a conta, com o token cifrado e a validade', async () => {
    const inicio = await comecarLogin('claude', { tipo: 'nova', alias: '', rotulo: '' }, dono);
    expect(inicio).toMatchObject({ fluxo: 'navegador', retorno: 'http://localhost:20140/callback', voltaSozinho: true });
    const feito = await concluirComEndereco(inicio.id, `http://localhost:20140/callback?code=cod&state=${st()}`, dono);
    expect(feito).toMatchObject({ provedorId: 'cc', ref: 'cc@paulo-marreira', nova: true });
    expect(motor.trocarCodigoPorToken).toHaveBeenCalledWith('claude', 'cod', { state: st(), codeVerifier: 'cv-1', retorno: 'http://localhost:20140/callback' });
    const { conta, credencial } = await credencialGravada(feito.contaId);
    expect(credencial).toMatchObject({ accessToken: 'at-1', refreshToken: 'rt-1', authType: 'oauth' });
    expect(credencial).not.toHaveProperty('expiresIn');
    expect(conta.email).toBe('paulo.marreira@exemplo.com');
    expect(conta.tokenExpiresAt?.getTime()).toBeGreaterThan(Date.now() + 3_500_000);
  });

  it('endereço de outro login (state diferente) é recusado e não troca código nenhum', async () => {
    const inicio = await comecarLogin('claude', { tipo: 'nova', alias: '', rotulo: '' }, dono);
    await expect(concluirComEndereco(inicio.id, 'http://localhost/callback?code=cod&state=outro', dono)).rejects.toThrow('state não confere');
    expect(motor.trocarCodigoPorToken).not.toHaveBeenCalled();
  });

  it('o login é de quem começou: outra pessoa não conclui', async () => {
    const inicio = await comecarLogin('claude', { tipo: 'nova', alias: '', rotulo: '' }, dono);
    await expect(concluirComEndereco(inicio.id, `cod#${st()}`, outro)).rejects.toThrow('outra pessoa');
  });

  it('código de uso único: o segundo envio não reusa o login', async () => {
    const inicio = await comecarLogin('claude', { tipo: 'nova', alias: 'pessoal', rotulo: '' }, dono);
    await concluirComEndereco(inicio.id, `cod#${st()}`, dono);
    await expect(concluirComEndereco(inicio.id, `cod#${st()}`, dono)).rejects.toThrow('expirou');
  });

  it('a rota /callback conclui pelo state, só para quem começou', async () => {
    const inicio = await comecarLogin('claude', { tipo: 'nova', alias: 'casa', rotulo: '' }, dono);
    await expect(consultarLogin(inicio.id, dono)).resolves.toEqual({ estado: 'aguardando' });
    const params = new URLSearchParams({ code: 'cod', state: st() });
    await expect(concluirPeloRetorno(params, outro)).rejects.toThrow('não é de um login em andamento');
    await expect(concluirPeloRetorno(params, dono)).resolves.toMatchObject({ ref: 'cc@casa' });
    // o modal que esperava na outra aba fica sabendo
    await expect(consultarLogin(inicio.id, dono)).resolves.toMatchObject({ estado: 'pronto', ref: 'cc@casa' });
  });

  it('apelido repetido ganha sufixo em vez de falhar', async () => {
    for (const esperado of ['cc@paulo-marreira', 'cc@paulo-marreira-2']) {
      const inicio = await comecarLogin('claude', { tipo: 'nova', alias: '', rotulo: '' }, dono);
      await expect(concluirComEndereco(inicio.id, `cod#${st()}`, dono)).resolves.toMatchObject({ ref: esperado });
    }
  });

  it('entrar de novo numa conta que pedia login: troca o token e volta a atender', async () => {
    const primeira = await comecarLogin('claude', { tipo: 'nova', alias: 'principal', rotulo: '' }, dono);
    const { contaId } = await concluirComEndereco(primeira.id, `cod#${st()}`, dono);
    await db().account.update({ where: { id: contaId }, data: { status: 'error', circuit: 'open', lastError: 'credencial recusada (401)' } });
    motor.trocarCodigoPorToken.mockResolvedValue({ ...tokens, accessToken: 'at-2' });
    const denovo = await comecarLogin('claude', { tipo: 'conta', contaId }, dono);
    await expect(concluirComEndereco(denovo.id, `cod2#${st()}`, dono)).resolves.toMatchObject({ contaId, nova: false });
    const { conta, credencial } = await credencialGravada(contaId);
    expect(credencial.accessToken).toBe('at-2');
    expect(conta).toMatchObject({ status: 'ok', circuit: 'closed', lastError: null });
  });

  it('provedor sem login pela conta no painel é recusado antes de chamar o motor', async () => {
    await expect(comecarLogin('zed', { tipo: 'nova', alias: '', rotulo: '' }, dono)).rejects.toThrow('não conecta pelo login');
    expect(motor.prepararLoginNoNavegador).not.toHaveBeenCalled();
  });
});

describe('login por código de dispositivo', () => {
  it('aguarda enquanto o provedor não libera e grava a conta quando libera', async () => {
    motor.pedirCodigoDeDispositivo.mockResolvedValue({ codigoDoUsuario: 'ABCD-1234', url: 'https://github.com/login/device', consulta: { codigoDoDispositivo: 'dc', codeVerifier: null, extras: {} }, intervaloS: 5, expiraEmS: 900 });
    const inicio = await comecarLogin('github', { tipo: 'nova', alias: 'empresa', rotulo: '' }, dono);
    expect(inicio).toMatchObject({ fluxo: 'dispositivo', codigo: 'ABCD-1234', url: 'https://github.com/login/device' });
    motor.consultarDispositivo.mockResolvedValueOnce({ estado: 'aguardando' });
    await expect(consultarLogin(inicio.id, dono)).resolves.toEqual({ estado: 'aguardando' });
    motor.consultarDispositivo.mockResolvedValueOnce({ estado: 'pronto', tokens: { accessToken: 'gho', providerSpecificData: { login: 'paulo' } } });
    await expect(consultarLogin(inicio.id, dono)).resolves.toMatchObject({ estado: 'pronto', ref: 'gh@empresa' });
    const conta = await db().account.findFirstOrThrow({ where: { alias: 'empresa' } });
    expect(conta.email).toBe('paulo');
  });

  it('recusa do provedor encerra o login com o motivo', async () => {
    motor.pedirCodigoDeDispositivo.mockResolvedValue({ codigoDoUsuario: 'X', url: 'https://github.com/login/device', consulta: { codigoDoDispositivo: 'dc', codeVerifier: null, extras: {} }, intervaloS: 5, expiraEmS: 900 });
    const inicio = await comecarLogin('github', { tipo: 'nova', alias: '', rotulo: '' }, dono);
    motor.consultarDispositivo.mockResolvedValueOnce({ estado: 'falhou', mensagem: 'expired_token' });
    await expect(consultarLogin(inicio.id, dono)).rejects.toThrow('expired_token');
    await expect(consultarLogin(inicio.id, dono)).rejects.toThrow('expirou');
  });
});

describe('credencial do login', () => {
  it('validade sai do expiresIn; identificação do e-mail ou do login do provedor', () => {
    const c = credencialDoLogin({ accessToken: 'a', expiresIn: 60, providerSpecificData: { login: 'gh-user' } }, 1_000);
    expect(c).toMatchObject({ identificacao: 'gh-user', expiraEm: new Date(61_000), metodo: 'oauth' });
    expect(c.motor).toMatchObject({ accessToken: 'a', expiresAt: new Date(61_000).toISOString(), lastRefreshAt: new Date(1_000).toISOString() });
  });

  it('token recém-saído do login não é renovado na primeira requisição (o Codex olha a idade do refresh token)', () => {
    const codex = credencialDoLogin({ accessToken: 'a', refreshToken: 'r', expiresIn: 10 * 86_400 });
    expect(getExecutor('codex').needsRefresh(codex.motor)).toBe(false);
  });
});
