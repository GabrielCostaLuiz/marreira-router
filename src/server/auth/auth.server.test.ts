// Login do painel contra o Postgres de teste: primeiro acesso por token, senha, trava por senhas erradas, cadastro
// público fechado e verificação em duas etapas (TOTP e código de recuperação).
import { createHmac, randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/server/db';
import { auth } from './index';
import { criarProprietario, esquecerTokenDePrimeiroAcesso, precisaDePrimeiroAcesso, tokenDePrimeiroAcesso } from './primeiro-acesso';
import { pode } from './papeis';
import { DadoRecusado } from './usuarios';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const EMAIL = 'dono@exemplo.com';
const SENHA = 'Trilho-Verde-2026!x';

/** TOTP de referência (RFC 6238: SHA-1, 30 s, 6 dígitos), independente do better-auth. */
function totp(segredoBase32: string, instante = Date.now()): string {
  const alfabeto = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of segredoBase32.replace(/=+$/, '').toUpperCase()) bits += alfabeto.indexOf(c).toString(2).padStart(5, '0');
  const chave = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(Math.floor(instante / 30_000)));
  const h = createHmac('sha1', chave).update(contador).digest();
  const deslocamento = h[h.length - 1]! & 0xf;
  const n = (h.readUInt32BE(deslocamento) & 0x7fffffff) % 1_000_000;
  return String(n).padStart(6, '0');
}

const cabecalhos = (extra: Record<string, string> = {}) => new Headers({ 'x-mr-ip-do-cliente': '10.1.2.3', origin: 'http://localhost:20140', ...extra });

/** Pelo handler HTTP, como o navegador: erro de hook vira resposta (chamando `auth.api` direto, ele é lançado). */
function postar(caminho: string, corpo: unknown, cookie?: string, ip?: string) {
  const headers = cabecalhos({ 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...(ip ? { 'x-mr-ip-do-cliente': ip } : {}) });
  return auth().handler(new Request(`http://localhost:20140/api/auth${caminho}`, { method: 'POST', headers, body: JSON.stringify(corpo) }));
}

/** `ip`: outro balde do limite de tentativas por IP do better-auth (memória do processo, compartilhada entre os testes). */
function entrar(senha = SENHA, ip?: string) {
  return postar('/sign-in/email', { email: EMAIL, password: senha }, undefined, ip);
}

const cookieDe = (r: Response) => r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');

/** Trilha de auditoria em ordem: `acao|ator|detalhe` (ator = nome de quem fez, ou '-' quando ninguém entrou). */
async function trilha() {
  const linhas = await db().auditLog.findMany({ orderBy: { id: 'asc' } });
  return linhas.map((l) => `${l.action}|${l.actorId ? l.actorName : '-'}|${l.detail}`);
}

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey" RESTART IDENTITY CASCADE');
});

beforeEach(async () => {
  await db().$executeRawUnsafe('TRUNCATE "User", "Session", "AuthAccount", "Verification", "TwoFactor", "Passkey", "AuditLog", "Settings" RESTART IDENTITY CASCADE');
  esquecerTokenDePrimeiroAcesso();
});

afterAll(async () => {
  await db().$disconnect();
});

async function criarDono() {
  return criarProprietario({ token: tokenDePrimeiroAcesso(), nome: 'Dono', email: EMAIL, senha: SENHA });
}

describe('primeiro acesso', () => {
  it('sem usuário, pede primeiro acesso; token errado não cria nada', async () => {
    expect(await precisaDePrimeiroAcesso()).toBe(true);
    tokenDePrimeiroAcesso();
    await expect(criarProprietario({ token: 'chute', nome: 'Invasor', email: 'x@y.com', senha: SENHA })).rejects.toThrow(DadoRecusado);
    expect(await db().user.count()).toBe(0);
  });

  it('com o token, cria o proprietário; o token morre e a instância não aceita outro', async () => {
    const token = tokenDePrimeiroAcesso();
    await criarProprietario({ token, nome: 'Dono', email: EMAIL, senha: SENHA });
    expect(await db().user.findUniqueOrThrow({ where: { email: EMAIL } })).toMatchObject({ role: 'owner', name: 'Dono' });
    expect(await precisaDePrimeiroAcesso()).toBe(false);
    await expect(criarProprietario({ token, nome: 'Outro', email: 'o@y.com', senha: SENHA })).rejects.toThrow(/inválido/);
    await expect(criarProprietario({ token: tokenDePrimeiroAcesso(), nome: 'Outro', email: 'o@y.com', senha: SENHA })).rejects.toThrow(/já foi configurada/);
    expect(await db().auditLog.findFirst({ where: { action: 'instancia.criada' } })).not.toBeNull();
  });

  it('dois envios ao mesmo tempo criam um proprietário só', async () => {
    const token = tokenDePrimeiroAcesso();
    const resultados = await Promise.allSettled([
      criarProprietario({ token, nome: 'Ana', email: 'ana@exemplo.com', senha: SENHA }),
      criarProprietario({ token, nome: 'Bruno', email: 'bruno@exemplo.com', senha: SENHA }),
    ]);
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await db().user.count()).toBe(1);
  });

  it('senha fraca é recusada com o motivo', async () => {
    await expect(criarProprietario({ token: tokenDePrimeiroAcesso(), nome: 'Dono', email: EMAIL, senha: 'senha123456789' })).rejects.toThrow(/fraca/);
    await expect(criarProprietario({ token: tokenDePrimeiroAcesso(), nome: 'Dono', email: EMAIL, senha: 'curta' })).rejects.toThrow(/12 caracteres/);
  });
});

describe('entrar com senha', () => {
  it('senha certa abre sessão (cookie) e a auditoria registra', async () => {
    await criarDono();
    const r = await entrar();
    expect(r.status).toBe(200);
    expect(cookieDe(r)).toContain('session_token');
    expect(await db().auditLog.findFirst({ where: { action: 'login.ok' } })).not.toBeNull();
  });

  it('cadastro público está fechado', async () => {
    const r = await auth().api.signUpEmail({ body: { email: 'novo@exemplo.com', password: SENHA, name: 'Novo' }, headers: cabecalhos(), asResponse: true });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(await db().user.count()).toBe(0);
  });

  it('5 senhas erradas travam a conta por 15 min: nem a senha certa entra, e a mensagem diz até quando', async () => {
    await criarDono();
    for (let i = 0; i < 5; i += 1) expect((await entrar('errada-errada-errada')).status).toBe(401);
    const travada = await entrar();
    expect(travada.status).toBe(403);
    expect((await travada.json()).message).toMatch(/Conta travada por senhas erradas até \d\d:\d\d/);
    expect(await db().auditLog.count({ where: { action: 'login.falhou' } })).toBe(4);
    expect(await db().auditLog.count({ where: { action: 'login.travado' } })).toBe(1);

    // passada a trava, a senha certa entra e zera a contagem
    await db().user.update({ where: { email: EMAIL }, data: { lockedUntil: new Date(Date.now() - 1000) } });
    expect((await entrar()).status).toBe(200);
    expect(await db().user.findUniqueOrThrow({ where: { email: EMAIL } })).toMatchObject({ failedLogins: 0, lockedUntil: null });
  });

  it('senhas erradas em paralelo contam uma a uma: 5 juntas travam a conta', async () => {
    await criarDono();
    const r = await Promise.all(Array.from({ length: 5 }, () => entrar('errada-errada-errada', '10.9.9.1')));
    expect(r.map((x) => x.status)).toEqual([401, 401, 401, 401, 401]);
    expect((await entrar(SENHA, '10.9.9.1')).status).toBe(403);
    expect(await db().auditLog.count({ where: { action: 'login.travado' } })).toBe(1);
  });

  it('rotas do better-auth sem tela não existem: ninguém troca o próprio nome (forjaria a auditoria) nem a senha por fora', async () => {
    await criarDono();
    const cookie = cookieDe(await entrar(SENHA, '10.9.9.2'));
    expect((await postar('/update-user', { name: 'Paulo Marreira' }, cookie)).status).toBe(404);
    expect((await postar('/change-password', { currentPassword: SENHA, newPassword: 'curta-mas-12', revokeOtherSessions: false }, cookie)).status).toBe(404);
    expect((await db().user.findUniqueOrThrow({ where: { email: EMAIL } })).name).toBe('Dono');
    expect((await auth().handler(new Request('http://localhost:20140/api/auth/get-session', { headers: cabecalhos({ cookie }) }))).status).toBe(200);
  });

  it('senha certa no meio zera a contagem de erros', async () => {
    await criarDono();
    for (let i = 0; i < 3; i += 1) await entrar('errada-errada-errada');
    await entrar();
    expect((await db().user.findUniqueOrThrow({ where: { email: EMAIL } })).failedLogins).toBe(0);
  });
});

describe('verificação em duas etapas', () => {
  it('liga o TOTP, e o login passa a pedir o código; código de recuperação entra uma vez só', async () => {
    await criarDono();
    const cookie = cookieDe(await entrar());
    const ligado = await auth().api.enableTwoFactor({ body: { password: SENHA }, headers: cabecalhos({ cookie }) });
    if (ligado.method !== 'totp') throw new Error('esperava TOTP');
    expect(ligado.backupCodes).toHaveLength(10);
    const segredo = new URL(ligado.totpURI).searchParams.get('secret')!;
    expect(await auth().api.verifyTOTP({ body: { code: totp(segredo) }, headers: cabecalhos({ cookie }) })).toBeTruthy();
    expect((await db().user.findUniqueOrThrow({ where: { email: EMAIL } })).twoFactorEnabled).toBe(true);
    // o segredo TOTP não fica legível no banco
    expect((await db().twoFactor.findFirstOrThrow()).secret).not.toContain(segredo);

    const passo1 = await entrar();
    const corpo = await passo1.json();
    expect(corpo.twoFactorRedirect).toBe(true);
    const cookie2fa = cookieDe(passo1);
    expect(cookie2fa).not.toMatch(/session_token=[^;s]/); // só o cookie de 2FA; o de sessão vem apagado

    const errado = await postar('/two-factor/verify-totp', { code: '000000' }, cookie2fa);
    expect(errado.status).toBeGreaterThanOrEqual(400);
    const certo = await postar('/two-factor/verify-totp', { code: totp(segredo) }, cookie2fa);
    expect(certo.status).toBe(200);
    expect(cookieDe(certo)).toContain('session_token');

    const recuperacao = ligado.backupCodes[0]!;
    const passoB = cookieDe(await entrar());
    expect((await postar('/two-factor/verify-backup-code', { code: recuperacao }, passoB)).status).toBe(200);
    const passoC = cookieDe(await entrar());
    expect((await postar('/two-factor/verify-backup-code', { code: recuperacao }, passoC)).status).toBeGreaterThanOrEqual(400);

    // A trilha conta a história certa: senha certa com 2FA pela frente NÃO é `login.ok` (era, antes do plugin).
    expect(await trilha()).toEqual([
      'instancia.criada|Dono|proprietário criado no primeiro acesso',
      'login.ok|Dono|',
      '2fa.ligado|Dono|app autenticador confirmado com o primeiro código',
      'login.senha-ok|Dono|senha certa; falta a verificação em duas etapas',
      'login.2fa-falhou|Dono|senha certa, app autenticador recusado',
      'login.ok|Dono|senha + app autenticador',
      'login.senha-ok|Dono|senha certa; falta a verificação em duas etapas',
      'login.ok|Dono|senha + código de recuperação',
      'login.senha-ok|Dono|senha certa; falta a verificação em duas etapas',
      'login.2fa-falhou|Dono|senha certa, código de recuperação recusado',
    ]);
  });

  it('códigos novos, desligar o 2FA e sair ficam na auditoria com quem fez', async () => {
    await criarDono();
    let cookie = cookieDe(await entrar());
    const ligado = await auth().api.enableTwoFactor({ body: { password: SENHA }, headers: cabecalhos({ cookie }) });
    if (ligado.method !== 'totp') throw new Error('esperava TOTP');
    const segredo = new URL(ligado.totpURI).searchParams.get('secret')!;
    const confirmado = await postar('/two-factor/verify-totp', { code: totp(segredo) }, cookie);
    expect(confirmado.status).toBe(200);
    cookie = cookieDe(confirmado); // ligar o 2FA gira a sessão

    expect((await postar('/two-factor/generate-backup-codes', { password: SENHA }, cookie)).status).toBe(200);
    const desligado = await postar('/two-factor/disable', { password: SENHA }, cookie);
    expect(desligado.status).toBe(200);
    cookie = cookieDe(desligado);
    expect((await postar('/sign-out', {}, cookie)).status).toBe(200);

    expect((await trilha()).slice(2)).toEqual([
      '2fa.ligado|Dono|app autenticador confirmado com o primeiro código',
      '2fa.codigos-novos|Dono|os 10 códigos anteriores deixaram de valer',
      '2fa.desligado|Dono|',
      'login.saiu|Dono|',
    ]);
  });
});

describe('papéis', () => {
  it('cada papel pode o que o protótipo diz', () => {
    expect(pode('owner', 'cofre.gerenciar')).toBe(true);
    expect(pode('admin', 'cofre.gerenciar')).toBe(false);
    expect(pode('operator', 'chaves.gerenciar')).toBe(false);
    expect(pode('operator', 'contas.operar')).toBe(true);
    expect(pode('viewer', 'requisicoes.ver')).toBe(true);
    expect(pode('viewer', 'requisicoes.conteudo')).toBe(false);
    expect(pode('finance', 'roteamento.editar')).toBe(false);
    expect(pode('qualquer', 'painel.ver')).toBe(false);
    expect(pode(null, 'painel.ver')).toBe(false);
    // Nome que todo objeto herda não é papel: com `in`, isto lançava em vez de negar.
    expect(pode('constructor', 'painel.ver')).toBe(false);
    expect(pode('toString', 'painel.ver')).toBe(false);
    expect(pode('__proto__', 'painel.ver')).toBe(false);
  });
});
