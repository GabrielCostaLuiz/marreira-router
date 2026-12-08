// Sondagem ativa contra o provedor de mentira e o Postgres de teste: o executor marca a conta na falha, a tarefa
// sonda quando a espera vence e aplica o resultado. Sem conta real.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { POST as chatCompletions } from '@/app/api/v1/chat/completions/route';
import { gerarChaveDeApi } from '@/server/chaves-de-api';
import { cofre } from '@/server/cofre';
import { db } from '@/server/db';
import { estadoVivo } from '@/server/estado';
import { invalidarFoto, obterFoto } from '@/server/foto';
import { esquecerChaves } from '@/server/proxy/chave';
import { esquecerCredencial, gravarCredenciais } from '@/server/proxy/credenciais';
import { zerarLimitador } from '@/server/proxy/limitador';
import { descarregarRegistros } from '@/server/proxy/registro';
import { backendEmMemoria, definirBackendKv } from '@/upstream/shims/kvStore';
import { iniciarProvedorFalso, type ProvedorFalso } from '@/upstream/teste/provedor-falso';
import { aplicarResultadoDaSonda, sondarContas, sondarUmaConta } from './sondagem';

process.env.MR_MASTER_KEY ??= randomBytes(32).toString('base64');

const MIN = 60_000;
const CONTAS = ['conta-boa', 'conta-429', 'conta-500', 'conta-401', 'conta-sem-saldo'];
let provedor: ProvedorFalso;
let chave = '';

async function criarConta(id: string, alias: string, apiKey: string) {
  const { dados, dataKeyId } = await cofre().cifrarCredencial(id, { apiKey });
  await db().account.create({ data: { id, providerId: 'fa', alias, label: alias, credentials: Uint8Array.from(dados), dataKeyId } });
}

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Account", "DataKey" RESTART IDENTITY CASCADE');
  definirBackendKv(backendEmMemoria());
  provedor = await iniciarProvedorFalso();
});

beforeEach(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await db().$executeRawUnsafe(
    'TRUNCATE "RequestAttempt", "RequestLog", "UsageDaily", "StatsDaily", "PoolMember", "Pool", "ComboStage", "Combo", "Rule", "QuotaWindow", "Account", "Provider", "ApiKey", "Model", "VirtualModel", "Settings", "AuditLog" RESTART IDENTITY CASCADE',
  );
  await db().settings.create({ data: { id: 1, data: { defaults: { cooldownMaxMin: 30, keepAliveS: 15 } } } });
  await db().provider.create({
    data: { id: 'fa', upstreamId: 'openai-compatible-chat-fa', name: 'Falso A', kind: 'apikey', strategy: 'priority', retries: 0, models: ['modelo-a'], config: { baseUrl: `${provedor.url}/v1` } },
  });
  await criarConta('conta-boa', 'boa', 'chave-boa');
  await criarConta('conta-429', 'limitada', 'chave-erro-429');
  await criarConta('conta-500', 'instavel', 'chave-erro-500');
  await criarConta('conta-401', 'morta', 'chave-erro-401');
  await db().model.create({ data: { id: 'modelo-a', name: 'Modelo A', family: 'teste', contextTokens: 100_000, capabilities: [], priceInPerM: 1, priceOutPerM: 2 } });
  const gerada = gerarChaveDeApi();
  chave = gerada.valor;
  await db().apiKey.create({
    data: { name: 'teste', prefix: gerada.prefixo, last4: gerada.ultimos4, hash: cofre().hashDaChaveDeApi(gerada.valor), scope: { providers: { fa: { mode: 'all' } }, clientSelect: true }, models: { mode: 'all' }, limits: {}, security: {} },
  });
  invalidarFoto();
  esquecerChaves();
  esquecerCredencial();
  zerarLimitador();
  for (const id of CONTAS) estadoVivo().esquecer(id);
  provedor.pedidos.length = 0;
});

afterAll(async () => {
  await descarregarRegistros();
  await estadoVivo().descarregar();
  await provedor.fechar();
  await db().$disconnect();
});

/** A conta como o roteador a enxerga agora (foto do banco + estado vivo). */
async function contaAgora(id: string, agora = Date.now()) {
  return estadoVivo()
    .sobrepor((await obterFoto()).foto, agora)
    .contas.find((c) => c.id === id)!;
}

/** O efeito de um 429 que anuncia a volta para daqui a 158 h, como o executor aplicaria (o provedor de mentira não
 *  anuncia: quem anuncia são os executores do Codex e do Antigravity). */
function marcar429Longo(contaId: string) {
  estadoVivo().registrarFalha(
    contaId,
    { status: 'cooldown', cooldownAte: Date.now() + 30 * MIN, ultimoErro: '429 · Resets in 158h', renovacaoAnunciada: Date.now() + 158 * 60 * MIN },
    false,
    'modelo-a',
  );
}

const sondas = () => provedor.pedidos.filter((p) => JSON.stringify(p.corpo).includes('"ping"'));

describe('sondagem de 429 com renovação anunciada longe', () => {
  it('só sonda depois da espera; a conta que voltou é liberada sem esperar as 158 h', async () => {
    marcar429Longo('conta-boa');
    await expect(sondarContas()).resolves.toEqual({ sondadas: 0, voltaram: 0, continuam: 0 });
    const depois = Date.now() + 31 * MIN;
    await expect(sondarContas(depois)).resolves.toEqual({ sondadas: 1, voltaram: 1, continuam: 0 });
    expect(sondas()).toHaveLength(1);
    expect(await contaAgora('conta-boa', depois)).toMatchObject({ status: 'ok', cooldownAte: null, ultimoErro: null, circuito: 'closed' });
    // a marca saiu: não sonda de novo
    await expect(sondarContas(depois + MIN)).resolves.toMatchObject({ sondadas: 0 });
    await estadoVivo().descarregar();
    expect(await db().account.findUniqueOrThrow({ where: { id: 'conta-boa' } })).toMatchObject({ status: 'ok', cooldownUntil: null });
  });

  it('a conta que continua limitada ganha nova espera (até o teto) e segue marcada', async () => {
    marcar429Longo('conta-429');
    await expect(sondarContas(Date.now() + 31 * MIN)).resolves.toEqual({ sondadas: 1, voltaram: 0, continuam: 1 });
    const conta = await contaAgora('conta-429');
    expect(conta.status).toBe('cooldown');
    expect(conta.cooldownAte).toBeGreaterThan(Date.now() + 29 * MIN);
    await expect(sondarContas(Date.now() + 61 * MIN)).resolves.toMatchObject({ sondadas: 1, continuam: 1 });
  });

  it('credencial recusada na sonda vira "pede login" e sai da sondagem', async () => {
    marcar429Longo('conta-401');
    await expect(sondarContas(Date.now() + 31 * MIN)).resolves.toMatchObject({ continuam: 1 });
    expect(await contaAgora('conta-401')).toMatchObject({ status: 'error', circuito: 'open' });
    await expect(sondarContas(Date.now() + 120 * MIN)).resolves.toMatchObject({ sondadas: 0 });
  });

  it('429 curto (sem renovação anunciada) não é sondado: o tráfego volta sozinho', async () => {
    estadoVivo().registrarFalha('conta-boa', { status: 'cooldown', cooldownAte: Date.now() + MIN, ultimoErro: '429' }, false, 'modelo-a');
    await expect(sondarContas(Date.now() + 2 * MIN)).resolves.toMatchObject({ sondadas: 0 });
    expect(sondas()).toHaveLength(0);
  });

  it('o admin mudou a conta no painel (pausou, trocou credencial): a marca some junto', async () => {
    marcar429Longo('conta-boa');
    estadoVivo().redefinir('conta-boa');
    await expect(sondarContas(Date.now() + 31 * MIN)).resolves.toMatchObject({ sondadas: 0 });
  });
});

describe('"Testar conta" e sondagem com a conta sem saldo no provedor', () => {
  it('o 400 de saldo da Anthropic não é "a conta voltou": entra em espera, e sai quando o crédito entra', async () => {
    await criarConta('conta-sem-saldo', 'sem-saldo', 'chave-sem-saldo');
    estadoVivo().esquecer('conta-sem-saldo');
    invalidarFoto();
    const testar = async () => {
      const servidor = await obterFoto();
      // Como o "Testar conta" do painel: a conta já sobreposta pelo estado vivo.
      const conta = estadoVivo().sobrepor(servidor.foto, Date.now()).contas.find((c) => c.id === 'conta-sem-saldo')!;
      const sonda = await sondarUmaConta({ id: `teste-${Date.now()}`, conta: { contaId: conta.id, upstreamId: 'openai-compatible-chat-fa', provedorId: 'fa' }, modelo: 'modelo-a', servidor });
      return aplicarResultadoDaSonda({ conta, modelo: 'modelo-a', resultado: sonda!.resultado, servidor, fuso: 'UTC' });
    };

    expect(await testar()).toMatchObject({ voltou: false, classe: 'quota' });
    const agora = await contaAgora('conta-sem-saldo');
    expect(agora).toMatchObject({ status: 'cooldown' });
    expect(agora.ultimoErro).toContain('conta sem saldo no provedor');

    // O crédito entrou (a chave passa a responder): o mesmo teste libera a conta.
    const { dados, dataKeyId } = await cofre().cifrarCredencial('conta-sem-saldo', { apiKey: 'chave-boa' });
    await db().account.update({ where: { id: 'conta-sem-saldo' }, data: { credentials: Uint8Array.from(dados), dataKeyId } });
    esquecerCredencial();
    expect(await testar()).toEqual({ voltou: true });
    expect(await contaAgora('conta-sem-saldo')).toMatchObject({ status: 'ok', cooldownAte: null, ultimoErro: null });
  });
});

describe('sondagem de circuito aberto', () => {
  it('o executor marca na falha; a sonda reabre enquanto falha e fecha quando a conta volta', async () => {
    // 3 requisições seguidas com 5xx na mesma conta abrem o circuito (o executor marca a conta com o modelo pedido)
    for (let i = 0; i < 3; i++) {
      const r = await chatCompletions(
        new Request('http://127.0.0.1:20140/v1/chat/completions', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${chave}` },
          body: JSON.stringify({ model: 'fa/modelo-a@instavel', messages: [{ role: 'user', content: 'oi' }] }),
        }),
      );
      expect(r.status).toBe(500);
    }
    expect(await contaAgora('conta-500')).toMatchObject({ circuito: 'open' });

    await expect(sondarContas(Date.now() + 6 * MIN)).resolves.toEqual({ sondadas: 1, voltaram: 0, continuam: 1 });
    expect(await contaAgora('conta-500')).toMatchObject({ circuito: 'open' });

    // o provedor voltou para esta conta (aqui: a credencial passou a ser aceita)
    await gravarCredenciais('conta-500', { apiKey: 'chave-boa' });
    await expect(sondarContas(Date.now() + 6 * MIN)).resolves.toEqual({ sondadas: 1, voltaram: 1, continuam: 0 });
    expect(await contaAgora('conta-500')).toMatchObject({ circuito: 'closed', status: 'ok' });
    // a sonda foi mínima: uma palavra, sem stream
    const ultima = sondas().at(-1)!;
    expect(ultima.corpo).toMatchObject({ stream: false, messages: [{ role: 'user', content: 'ping' }] });
  });
});

describe('Testar conta (a mesma sonda, por clique no painel)', () => {
  const dono = { id: 'dono', nome: 'Paulo', email: 'dono@exemplo.com', papel: 'owner' as const, doisFatores: true, ip: '127.0.0.1' };

  it('conta que responde: latência, sem cota quando o provedor não informa, e auditoria', async () => {
    const { testarConta } = await import('@/server/painel/testar-conta');
    const r = await testarConta('conta-boa', dono);
    expect(r).toMatchObject({ ok: true, ref: 'fa@boa', modelo: 'modelo-a', semCota: 'O provedor não informa a cota por API.' });
    expect(sondas()).toHaveLength(1);
    expect(await db().auditLog.findFirst({ where: { action: 'conta.testada', target: 'fa@boa' } })).not.toBeNull();
  });

  it('429 no teste põe o modelo testado em espera na conta, como numa requisição', async () => {
    const { testarConta } = await import('@/server/painel/testar-conta');
    const r = await testarConta('conta-429', dono);
    expect(r).toMatchObject({ ok: false, status: 429, pedeLogin: false, soOModelo: true });
    expect(r.ok === false && r.esperaAte).toBeGreaterThan(Date.now());
    const conta = await contaAgora('conta-429');
    expect(conta.status).toBe('ok');
    expect(Object.keys(conta.esperasPorModelo)).toEqual([r.modelo]);
  });

  it('conta com credencial recusada que voltou: o teste a tira do erro; pausada continua pausada', async () => {
    const { testarConta } = await import('@/server/painel/testar-conta');
    await expect(testarConta('conta-401', dono)).resolves.toMatchObject({ ok: false, pedeLogin: true });
    await gravarCredenciais('conta-401', { apiKey: 'chave-boa' });
    await expect(testarConta('conta-401', dono)).resolves.toMatchObject({ ok: true });
    expect(await contaAgora('conta-401')).toMatchObject({ status: 'ok', circuito: 'closed' });

    await db().account.update({ where: { id: 'conta-boa' }, data: { status: 'paused' } });
    invalidarFoto();
    await expect(testarConta('conta-boa', dono)).resolves.toMatchObject({ ok: true });
    expect(await contaAgora('conta-boa')).toMatchObject({ status: 'paused' });
  });
});
