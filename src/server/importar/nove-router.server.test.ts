// Importação do 9router contra o Postgres de teste, a partir de um banco SQLite de mentira com o MESMO esquema do
// 9router 0.5 (tokens falsos). Cobre: leitura, prévia (apelidos, conflitos, o que fica de fora), aplicação (cofre,
// estado do 9router fora da credencial, combos, chave nova) e reimportação sem duplicar. Nenhuma chamada de rede.
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { invalidarFoto } from '@/server/foto';
import type { Ator } from '@/server/painel/acao';
import { aplicarImportacao, credencialDoMotor, estadoAtual, lerFonteDo9router, planejarImportacao, type FonteDo9router } from './nove-router';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const ator: Ator = { id: 'dono', nome: 'Paulo', email: 'p@x', papel: 'owner', doisFatores: true, ip: '127.0.0.1' };
const pasta = mkdtempSync(join(tmpdir(), 'mr-9router-'));
const arquivo = join(pasta, 'data.sqlite');

function criarBancoDeMentira() {
  const b = new DatabaseSync(arquivo);
  b.exec(`
    CREATE TABLE _meta (key TEXT, value TEXT);
    CREATE TABLE apiKeys (id TEXT, key TEXT, name TEXT, machineId TEXT, isActive INTEGER, createdAt TEXT, accessRestricted INTEGER, accessAllow TEXT);
    CREATE TABLE combos (id TEXT, name TEXT, kind TEXT, models TEXT, createdAt TEXT, updatedAt TEXT);
    CREATE TABLE kv (scope TEXT, key TEXT, value TEXT);
    CREATE TABLE providerConnections (id TEXT, provider TEXT, authType TEXT, name TEXT, email TEXT, priority INTEGER, isActive INTEGER, data TEXT, createdAt TEXT, updatedAt TEXT);
    CREATE TABLE providerNodes (id TEXT, type TEXT, name TEXT, data TEXT, createdAt TEXT, updatedAt TEXT);
    CREATE TABLE settings (id INTEGER, data TEXT);
    CREATE TABLE usageHistory (id INTEGER, timestamp TEXT);
  `);
  const conexao = b.prepare('INSERT INTO providerConnections VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const agora = '2026-11-01T00:00:00Z';
  const oauth = (extra: object) => JSON.stringify({ accessToken: 'at-falso', refreshToken: 'rt-falso', expiresAt: '2026-12-01T10:00:00.000Z', testStatus: 'active', backoffLevel: 0, lastUsedAt: agora, consecutiveUseCount: 3, 'modelLock_claude-opus-5-5': null, ...extra });
  conexao.run('c-ag-1', 'antigravity', 'oauth', 'paulo@exemplo.com', 'paulo@exemplo.com', 1, 1, oauth({ projectId: 'proj-1' }), agora, agora);
  conexao.run('c-ag-2', 'antigravity', 'oauth', '', 'time@exemplo.com', 2, 0, oauth({ projectId: 'proj-2' }), agora, agora);
  conexao.run('c-cx', 'codex', 'oauth', 'Codex', 'cx@exemplo.com', 1, 1, oauth({ idToken: 'id-falso', providerSpecificData: { chatgptAccountId: 'acc-1', chatgptPlanType: 'plus' }, errorCode: 429, lastError: 'limite', lastPingAt: agora }), agora, agora);
  conexao.run('c-ds', 'deepseek', 'apikey', 'DeepSeek', null, 1, 1, JSON.stringify({ apiKey: 'sk-falsa-abcd1234', testStatus: 'active' }), agora, agora);
  conexao.run('c-ol', 'ollama', 'apikey', 'Ollama Cloud', null, 1, 1, JSON.stringify({ apiKey: 'ol-falsa-9999', backoffLevel: 0 }), agora, agora);
  conexao.run('c-x', 'provedor-que-nao-existe', 'apikey', 'Estranho', null, 1, 1, JSON.stringify({ apiKey: 'x' }), agora, agora);
  b.prepare('INSERT INTO combos VALUES (?, ?, ?, ?, ?, ?)').run('k1', 'Dev', null, JSON.stringify(['ag/claude-opus-5-5-high', 'deepseek/deepseek-v4-pro', 'gc/gemini-qualquer', 'ag/modelo-que-nao-existe']), agora, agora);
  const kv = b.prepare('INSERT INTO kv VALUES (?, ?, ?)');
  kv.run('customModels', 'gc|gemini-proprio|llm', '{}');
  kv.run('customModels', 'ag|ag-proprio|llm', '{}');
  kv.run('disabledModels', 'ollama', JSON.stringify(['glm-5']));
  kv.run('gemini_thought_signatures', 'call_1', 'x');
  b.prepare('INSERT INTO settings VALUES (1, ?)').run(JSON.stringify({ providerStrategies: { antigravity: { fallbackStrategy: 'round-robin' } }, comboStrategies: { Dev: { fallbackStrategy: 'fusion' } }, tunnelUrl: 'https://segredo.exemplo' }));
  b.prepare('INSERT INTO _meta VALUES (?, ?)').run('appVersion', '0.5.104');
  b.prepare('INSERT INTO apiKeys VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run('k', 'sk-antiga', 'OpenCode', 'm', 1, agora, 0, null);
  for (let i = 0; i < 3; i++) b.prepare('INSERT INTO usageHistory VALUES (?, ?)').run(i, agora);
  b.close();
}

let fonte: FonteDo9router;

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey", "Provider", "Combo", "ComboStage", "ApiKey", "AuditLog", "Model", "Settings" RESTART IDENTITY CASCADE');
  invalidarFoto();
  criarBancoDeMentira();
  fonte = lerFonteDo9router(arquivo);
});

afterAll(async () => {
  rmSync(pasta, { recursive: true, force: true });
  await db().$disconnect();
});

describe('leitura', () => {
  it('lê conexões, combos, modelos próprios e desligados, estratégias e o que fica de fora', () => {
    expect(fonte.versao).toBe('0.5.104');
    expect(fonte.conexoes.map((c) => c.provedor)).toEqual(['antigravity', 'antigravity', 'codex', 'deepseek', 'ollama', 'provedor-que-nao-existe']);
    expect(fonte.conexoes[1]?.ativa).toBe(false);
    expect(fonte.modelosProprios).toEqual({ gc: ['gemini-proprio'], ag: ['ag-proprio'] });
    expect(fonte.modelosDesligados).toEqual({ ollama: ['glm-5'] });
    expect(fonte.estrategias).toEqual({ antigravity: 'round-robin' });
    expect(fonte.combos).toEqual([{ nome: 'Dev', modelos: expect.any(Array), estrategia: 'fusion' }]);
    expect([fonte.chavesAntigas, fonte.historico]).toEqual([1, 3]);
  });

  it('arquivo que não é de 9router é recusado com o motivo', () => {
    const outro = join(pasta, 'outro.sqlite');
    const b = new DatabaseSync(outro);
    b.exec('CREATE TABLE coisa (id TEXT)');
    b.close();
    expect(() => lerFonteDo9router(outro)).toThrow(/não parece o banco de um 9router/);
    const texto = join(pasta, 'texto.sqlite');
    writeFileSync(texto, 'isto não é sqlite');
    expect(() => lerFonteDo9router(texto)).toThrow();
  });

  it('a credencial vai sem o estado de uso do 9router', () => {
    const c = credencialDoMotor(fonte.conexoes[2]!.dados);
    expect(Object.keys(c).sort()).toEqual(['accessToken', 'expiresAt', 'idToken', 'providerSpecificData', 'refreshToken']);
  });
});

describe('prévia', () => {
  it('mapeia provedores pelo prefixo daqui, dá apelido a cada conta e diz o que fica de fora', async () => {
    const p = planejarImportacao(fonte, await estadoAtual(), 'pt-BR');
    expect(p.contas.map((c) => [c.prefixo, c.alias, c.situacao])).toEqual([
      ['ag', 'paulo', 'importar'], // nome = e-mail: o apelido é a parte antes do @
      ['ag', 'time', 'importar'],
      ['cx', 'codex', 'importar'],
      ['ds', 'deepseek', 'importar'],
      ['ollama', 'ollama-cloud', 'importar'],
      [null, '', 'sem-provedor'],
    ]);
    expect(p.contas[3]?.identificacao).toBe('chave …1234');
    expect(p.provedores.find((x) => x.prefixo === 'ag')).toMatchObject({ novo: true, estrategia: 'round-robin', proprios: ['ag-proprio'] });
    expect(p.provedores.find((x) => x.prefixo === 'ollama')?.desligados).toEqual(['glm-5']);
    const dev = p.combos[0]!;
    expect(dev).toMatchObject({ id: 'dev', situacao: 'importar', estagios: [{ prefixo: 'ag', modelo: 'claude-opus-5-5-high' }, { prefixo: 'ds', modelo: 'deepseek-v4-pro' }] });
    expect(dev.ignorados.map((i) => i.ref)).toEqual(['gc/gemini-qualquer', 'ag/modelo-que-nao-existe']);
    expect(dev.aviso).toMatch(/fusion/);
    expect(p.avisos.join(' ')).toMatch(/MESMO refresh token/);
    expect(p.ficaDeFora.join(' ')).toMatch(/chave de API antiga/);
    expect(p.ficaDeFora.join(' ')).toMatch(/Gemini CLI|gc/);
  });
});

describe('aplicar', () => {
  it('cria provedores, contas cifradas e o combo; gera a chave nova; não chama a rede', async () => {
    const rede = vi.spyOn(globalThis, 'fetch');
    const escolhidas = fonte.conexoes.map((c) => c.id);
    const r = await aplicarImportacao(fonte, { contas: escolhidas, combos: true, gerarChave: true }, ator, true);
    expect(rede).not.toHaveBeenCalled();
    rede.mockRestore();

    expect(r.provedoresNovos.sort()).toEqual(['ag', 'cx', 'ds', 'ollama']);
    expect(r.contas).toEqual(['ag@paulo', 'cx@codex', 'ds@deepseek', 'ollama@ollama-cloud', 'ag@time']);
    expect(r.combos).toEqual(['dev']);
    expect(r.falhas).toEqual([]);
    expect(r.chave?.valor).toMatch(/^mr_/);

    const time = await db().account.findFirstOrThrow({ where: { providerId: 'ag', alias: 'time' } });
    expect(time.status).toBe('paused');
    expect(time.tags).toEqual(['importada']);
    expect(time.tokenExpiresAt?.toISOString()).toBe('2026-12-01T10:00:00.000Z');
    const credencial = await cofre().decifrarCredencial<Record<string, unknown>>(time.id, time.credentials, time.dataKeyId);
    expect(credencial).toEqual({ accessToken: 'at-falso', refreshToken: 'rt-falso', expiresAt: '2026-12-01T10:00:00.000Z', projectId: 'proj-2' });

    const ollama = await db().provider.findUniqueOrThrow({ where: { id: 'ollama' } });
    expect(ollama.models).not.toContain('glm-5');
    expect((await db().provider.findUniqueOrThrow({ where: { id: 'ag' } })).models).toContain('ag-proprio');
    expect((await db().provider.findUniqueOrThrow({ where: { id: 'ag' } })).strategy).toBe('round_robin'); // enum do banco (estrategiaParaOBanco)

    const estagios = await db().comboStage.findMany({ where: { comboId: 'dev' }, orderBy: { position: 'asc' } });
    expect(estagios.map((e) => [e.model, (e.target as { id: string }).id, e.tries])).toEqual([
      ['claude-opus-5-5-high', 'ag', 2],
      ['deepseek-v4-pro', 'ds', 1],
    ]);
    expect(estagios[0]?.advanceOn).toEqual(expect.arrayContaining(['quota', '5xx', 'timeout', 'context', 'auth']));

    const chave = await db().apiKey.findFirstOrThrow({ where: { name: 'Importada do 9router' } });
    expect(Object.keys((chave.scope as { providers: object }).providers).sort()).toEqual(['ag', 'cx', 'ds', 'ollama']);
    expect(await db().auditLog.count({ where: { action: 'conta.importada' } })).toBe(5);
    // Nenhum token na auditoria.
    expect(JSON.stringify(await db().auditLog.findMany())).not.toMatch(/rt-falso|at-falso|sk-falsa/);
  });

  it('importar de novo não duplica: tudo aparece como já existente', async () => {
    const p = planejarImportacao(fonte, await estadoAtual(), 'pt-BR');
    expect(p.contas.filter((c) => c.situacao === 'importar')).toEqual([]);
    expect(p.combos[0]?.situacao).toBe('ja-existe');
    await expect(aplicarImportacao(fonte, { contas: fonte.conexoes.map((c) => c.id), combos: false, gerarChave: false }, ator, true)).rejects.toThrow(/Nada para importar/);
  });
});
