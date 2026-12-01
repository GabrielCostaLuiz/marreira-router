// Gravação do estado vivo em série: com duas gravações da mesma conta ao mesmo tempo, a mais velha podia chegar por
// último e ficar no banco. A segunda só começa quando a primeira termina, e quem chama espera as duas.
import { describe, expect, it } from 'vitest';
import { EstadoVivo } from './estado';
import { ocuparConta, zerarOcupacao } from './ocupacao';

describe('estado vivo: gravação em série', () => {
  it('a segunda gravação espera a primeira, e o banco fica com o estado mais novo', async () => {
    const chamadas: Array<{ dados: Record<string, unknown>; soltar: () => void }> = [];
    const estado = new EstadoVivo((_conta, dados) => new Promise<void>((soltar) => chamadas.push({ dados, soltar })));
    const ok = { status: 'ok', circuito: 'closed' } as const;

    estado.registrarSucesso('c1', 1_000, 10, ok);
    const primeira = estado.descarregar();
    await new Promise((resolver) => setTimeout(resolver, 0));
    expect(chamadas).toHaveLength(1); // a primeira está gravando (presa até soltar)
    estado.registrarSucesso('c1', 2_000, 10, ok);
    const segunda = estado.descarregar();
    await new Promise((resolver) => setTimeout(resolver, 0));
    expect(chamadas).toHaveLength(1); // a segunda não começou: espera a primeira

    chamadas[0]?.soltar();
    await primeira;
    await new Promise((resolver) => setTimeout(resolver, 0));
    expect(chamadas).toHaveLength(2);
    expect(chamadas[1]?.dados.lastUsedAt).toEqual(new Date(2_000));

    chamadas[1]?.soltar();
    await segunda;
  });
});

describe('estado vivo: texto vindo de fora', () => {
  it('modelo com NUL e erro com meio emoji chegam ao banco limpos (senão o Postgres recusa a gravação inteira)', async () => {
    const gravadas: Array<Record<string, unknown>> = [];
    const estado = new EstadoVivo(async (_conta, dados) => void gravadas.push(dados));
    // O nome do modelo vem do cliente; a mensagem, do provedor, cortada no meio de um emoji.
    estado.registrarFalha('c1', { cooldownAte: Date.now() + 60_000, ultimoErro: 'cota esgotada 😀'.slice(0, -1), porModelo: true }, false, 'gpt\u0000-5');
    await estado.descarregar();

    expect(gravadas).toHaveLength(1);
    const texto = JSON.stringify(gravadas[0]);
    expect(texto).not.toMatch(/\\u0000|\\ud83d/);
    expect(gravadas[0]).toMatchObject({ lastError: 'cota esgotada �', modelCooldowns: { 'gpt-5': { erro: 'cota esgotada �' } } });
  });
});

describe('estado vivo: espera por modelo', () => {
  const conta = (esperasPorModelo: Record<string, { ate: number; erro: string }> = {}) => ({
    id: 'c1', provedorId: 'cc', alias: 'a', rotulo: 'a', tags: [], prioridade: 1, peso: 100, status: 'ok' as const,
    cooldownAte: null, ultimoErro: null, circuito: 'closed' as const, cotas: [], esperasPorModelo, maxSimultaneas: 0, emCurso: 0,
  });
  const foto = (c = conta()) => ({ provedores: [], contas: [c], pools: [], modelos: [], modelosVirtuais: [], combos: [], regras: [], padroes: { estrategia: 'priority' as const, timeoutS: 60, retries: 0, fuso: 'UTC', idioma: 'pt-BR' as const }, estatisticas: {} });
  // A gravação descarta a espera vencida pelo relógio de verdade: os instantes partem de agora.
  const T = Date.now();
  const cota = { status: 'cooldown' as const, cooldownAte: T + 60_000, ultimoErro: '429 · cota do opus', porModelo: true as const };

  it('cota de um modelo põe em espera SÓ ele; a conta segue ok e o banco recebe o mapa', async () => {
    const gravados: Array<Record<string, unknown>> = [];
    const estado = new EstadoVivo(async (_c, dados) => void gravados.push(dados));
    estado.sobrepor(foto(), T);
    estado.registrarFalha('c1', cota, false, 'opus');
    const c = estado.sobrepor(foto(), T).contas[0]!;
    expect(c.status).toBe('ok');
    expect(c.cooldownAte).toBeNull();
    expect(c.esperasPorModelo).toEqual({ opus: { ate: T + 60_000, erro: '429 · cota do opus' } });
    await estado.descarregar();
    expect(gravados[0]).toMatchObject({ lastError: '429 · cota do opus', modelCooldowns: { opus: { ate: T + 60_000, erro: '429 · cota do opus' } } });
    expect(gravados[0]).not.toHaveProperty('status');
    expect(gravados[0]).not.toHaveProperty('cooldownUntil');
  });

  it('sucesso no MESMO modelo desmente a espera (também a que veio do banco); em outro modelo, não', async () => {
    const gravados: Array<Record<string, unknown>> = [];
    const estado = new EstadoVivo(async (_c, dados) => void gravados.push(dados));
    const doBanco = conta({ opus: { ate: T + 60_000, erro: '429' }, sonnet: { ate: T + 60_000, erro: '429' } });
    estado.sobrepor(foto(doBanco), T);
    estado.registrarSucesso('c1', T + 1, 100, doBanco, 'haiku');
    expect(Object.keys(estado.sobrepor(foto(doBanco), T + 1).contas[0]!.esperasPorModelo)).toEqual(['opus', 'sonnet']);
    estado.registrarSucesso('c1', T + 2, 100, doBanco, 'opus');
    expect(Object.keys(estado.sobrepor(foto(doBanco), T + 2).contas[0]!.esperasPorModelo)).toEqual(['sonnet']);
    await estado.descarregar();
    expect(gravados.at(-1)).toMatchObject({ modelCooldowns: { sonnet: { ate: T + 60_000, erro: '429' } } });
  });

  it('espera vencida some da foto; a renovação anunciada leva à sondagem do modelo', () => {
    const estado = new EstadoVivo(async () => undefined);
    estado.sobrepor(foto(), T);
    estado.registrarFalha('c1', { ...cota, renovacaoAnunciada: T + 9_000_000 }, false, 'opus');
    expect(estado.paraSondar(estado.sobrepor(foto(), T + 30_000), T + 30_000)).toEqual([]);
    const depois = estado.sobrepor(foto(), T + 62_000);
    expect(depois.contas[0]!.esperasPorModelo).toEqual({});
    expect(estado.paraSondar(depois, T + 62_000)).toEqual([{ contaId: 'c1', modelo: 'opus', motivo: 'renovacao' }]);
  });

  it('sem o modelo (chamada antiga), o efeito por modelo vale para a conta inteira', () => {
    const estado = new EstadoVivo(async () => undefined);
    estado.registrarFalha('c1', cota, false);
    expect(estado.sobrepor(foto(), T).contas[0]).toMatchObject({ status: 'cooldown', cooldownAte: T + 60_000, esperasPorModelo: {} });
  });

  it('latência só de resposta em stream: sem stream (null) não entra no p95 da estratégia "mais rápida"', () => {
    const estado = new EstadoVivo(async () => undefined);
    estado.registrarSucesso('c1', T, null, conta());
    expect(estado.sobrepor(foto(), T).estatisticas.c1?.p95Ms).toBeNull();
    estado.registrarSucesso('c1', T, 420, conta());
    expect(estado.sobrepor(foto(), T).estatisticas.c1?.p95Ms).toBe(420);
  });

  it('o admin mexeu na conta (redefinir): some a espera viva dos modelos', () => {
    const estado = new EstadoVivo(async () => undefined);
    estado.registrarFalha('c1', cota, false, 'opus');
    estado.redefinir('c1');
    expect(estado.sobrepor(foto(), T).contas[0]!.esperasPorModelo).toEqual({});
  });
});

describe('estado vivo: pedidos em andamento', () => {
  const conta = { id: 'c1', provedorId: 'cc', alias: 'a', rotulo: 'a', tags: [], prioridade: 1, peso: 100, status: 'ok' as const, cooldownAte: null, ultimoErro: null, circuito: 'closed' as const, cotas: [], esperasPorModelo: {}, maxSimultaneas: 2, emCurso: 0 };
  const foto = { provedores: [], contas: [conta], pools: [], modelos: [], modelosVirtuais: [], combos: [], regras: [], padroes: { estrategia: 'priority' as const, timeoutS: 60, retries: 0, fuso: 'UTC', idioma: 'pt-BR' as const }, estatisticas: {} };

  it('a foto sai com o que a conta atende agora, vindo da ocupação (a do banco é sempre 0), e com o teto intacto', () => {
    zerarOcupacao();
    const estado = new EstadoVivo(async () => undefined);
    expect(estado.sobrepor(foto, 1_000).contas[0]).toMatchObject({ emCurso: 0, maxSimultaneas: 2 });
    const liberar = ocuparConta('c1', 2)!;
    ocuparConta('c1', 2);
    expect(estado.sobrepor(foto, 1_000).contas[0]).toMatchObject({ emCurso: 2, maxSimultaneas: 2 });
    liberar();
    expect(estado.sobrepor(foto, 1_000).contas[0]!.emCurso).toBe(1);
    // Conta com estado vivo (falha registrada) também leva a contagem.
    estado.registrarFalha('c1', { status: 'cooldown', cooldownAte: 5_000, ultimoErro: 'x' }, false);
    expect(estado.sobrepor(foto, 1_000).contas[0]!.emCurso).toBe(1);
    zerarOcupacao();
  });
});
