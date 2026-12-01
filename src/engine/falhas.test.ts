import { describe, expect, it } from 'vitest';
import { classificarFalha, decidir, efeitoNaConta, mensagemLegivel, repeteNaMesmaConta, semSaldo } from './falhas';

const legivel = (texto: string) => mensagemLegivel(texto, 'pt-BR');

// O que a Anthropic devolve com o crédito acabado, como o motor do 9router entrega (`[400]: {json}`).
const SALDO_DA_ANTHROPIC =
  '[400]: {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."},"request_id":"req_1"}';

describe('classificarFalha', () => {
  it.each([
    [{ status: 429, mensagem: 'Rate limit' }, 'quota'],
    [{ status: 400, mensagem: SALDO_DA_ANTHROPIC }, 'quota'],
    [{ status: 402, mensagem: '[402]: {"error":{"message":"Insufficient Balance"}}' }, 'quota'],
    [{ status: 400, mensagem: '[400]: {"error":{"message":"Insufficient credits"}}' }, 'quota'],
    [{ status: 401, mensagem: 'invalid token' }, 'auth'],
    [{ status: 403, mensagem: 'forbidden' }, 'auth'],
    [{ status: 500, mensagem: 'boom' }, '5xx'],
    [{ status: 529, mensagem: 'overloaded' }, '5xx'],
    [{ status: 0, mensagem: 'ECONNRESET' }, '5xx'],
    [{ status: 504, mensagem: 'gateway timeout' }, 'timeout'],
    [{ status: 200, mensagem: '', estourouTempo: true }, 'timeout'],
    [{ status: 400, mensagem: 'prompt is too long: 312000 tokens > 200000 maximum' }, 'context'],
    [{ status: 413, mensagem: 'payload too large' }, 'context'],
    [{ status: 400, mensagem: 'messages: field required' }, 'client'],
    [{ status: 404, mensagem: 'model not found' }, 'client'],
  ])('%j → %s', (falha, classe) => {
    expect(classificarFalha(falha)).toBe(classe);
  });

  it('só o 400/402 com a frase de saldo é falta de saldo: erro do pedido que cita crédito continua do cliente', () => {
    expect(semSaldo({ status: 400, mensagem: SALDO_DA_ANTHROPIC })).toBe(true);
    expect(semSaldo({ status: 402, mensagem: '' })).toBe(true);
    expect(semSaldo({ status: 400, mensagem: 'messages.0.content: o texto fala do credit balance do cliente' })).toBe(false);
    expect(semSaldo({ status: 404, mensagem: SALDO_DA_ANTHROPIC })).toBe(false);
    expect(semSaldo({ status: 429, mensagem: 'Rate limit' })).toBe(false);
  });
});

describe('decidir', () => {
  const estagio = { avancaEm: ['quota', '5xx'] as const, tentativas: 2 };
  const base = { estagio: { ...estagio, avancaEm: [...estagio.avancaEm] }, tentativasNoEstagio: 1, restamCandidatas: true, haProximoEstagio: true };

  it('erro do pedido devolve na hora, mesmo havendo contas', () => {
    expect(decidir({ ...base, classe: 'client' })).toBe('devolver');
  });

  it('cota: tenta outra conta do estágio enquanto houver tentativa', () => {
    expect(decidir({ ...base, classe: 'quota' })).toBe('outra-conta');
  });

  it('estágio esgotado: avança se o portão inclui a classe, senão devolve', () => {
    expect(decidir({ ...base, tentativasNoEstagio: 2, classe: 'quota' })).toBe('proximo-estagio');
    expect(decidir({ ...base, tentativasNoEstagio: 2, classe: 'timeout' })).toBe('devolver');
    expect(decidir({ ...base, restamCandidatas: false, classe: '5xx' })).toBe('proximo-estagio');
  });

  it('último estágio esgotado devolve', () => {
    expect(decidir({ ...base, tentativasNoEstagio: 2, haProximoEstagio: false, classe: 'quota' })).toBe('devolver');
  });

  it('contexto estourado não tenta outra conta com o mesmo modelo', () => {
    expect(decidir({ ...base, classe: 'context' })).toBe('devolver');
    expect(decidir({ ...base, estagio: { avancaEm: ['context'], tentativas: 2 }, classe: 'context' })).toBe('proximo-estagio');
  });
});

describe('efeitoNaConta', () => {
  const AGORA = Date.UTC(2026, 10, 26, 14, 30);
  const base = { status: 429, mensagem: 'Individual quota reached', agora: AGORA, esperaMaximaMin: 30, falhasSeguidas: 1, fuso: 'America/Manaus', idioma: 'pt-BR' as const };

  it('429 com renovação próxima: espera até ela', () => {
    expect(efeitoNaConta({ ...base, classe: 'quota', renovaEm: AGORA + 10 * 60_000 })).toMatchObject({ status: 'cooldown', cooldownAte: AGORA + 10 * 60_000, porModelo: true });
  });

  it('429 dizendo "volta em 158 h": espera só o teto e anota a renovação anunciada para a sondagem', () => {
    const efeito = efeitoNaConta({ ...base, classe: 'quota', renovaEm: AGORA + 158 * 3_600_000 });
    expect(efeito?.cooldownAte).toBe(AGORA + 30 * 60_000);
    expect(efeito?.renovacaoAnunciada).toBe(AGORA + 158 * 3_600_000);
    expect(efeito?.ultimoErro).toContain('confirmando por sondagem');
  });

  it('429 sem hora de renovação: espera o teto', () => {
    expect(efeitoNaConta({ ...base, classe: 'quota', renovaEm: null })?.cooldownAte).toBe(AGORA + 30 * 60_000);
  });

  it('sem saldo: espera a CONTA inteira (o crédito é dela), pouco, sem anunciar renovação, e diz o que fazer', () => {
    const efeito = efeitoNaConta({ ...base, classe: 'quota', status: 400, mensagem: SALDO_DA_ANTHROPIC, renovaEm: AGORA + 158 * 3_600_000 });
    expect(efeito).toMatchObject({ status: 'cooldown', cooldownAte: AGORA + 5 * 60_000 });
    expect(efeito?.porModelo).toBeUndefined();
    expect(efeito?.renovacaoAnunciada).toBeUndefined();
    expect(efeito?.ultimoErro).toBe('400 · Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits. (conta sem saldo no provedor: adicione créditos lá e use “Testar conta” para liberar)');
    // O teto das configurações vale quando é menor que 5 min.
    expect(efeitoNaConta({ ...base, esperaMaximaMin: 2, classe: 'quota', status: 402, mensagem: '', renovaEm: null })?.cooldownAte).toBe(AGORA + 2 * 60_000);
    expect(efeitoNaConta({ ...base, idioma: 'en', classe: 'quota', status: 402, mensagem: 'Insufficient Balance', renovaEm: null })?.ultimoErro).toContain('out of credit');
  });

  it('401: conta com erro e circuito aberto, pedindo login (a conta inteira, não só o modelo)', () => {
    const efeito = efeitoNaConta({ ...base, classe: 'auth', status: 401, renovaEm: null });
    expect(efeito).toMatchObject({ status: 'error', circuito: 'open' });
    expect(efeito?.porModelo).toBeUndefined();
  });

  it('401 por permissão que falta na chave: espera só o modelo, sem pedir login', () => {
    const mensagem = '[401]: The API key you used is missing the permission text_to_speech to execute this operation.';
    const efeito = efeitoNaConta({ ...base, classe: 'auth', status: 401, mensagem, renovaEm: null });
    expect(efeito).toMatchObject({ status: 'cooldown', cooldownAte: AGORA + 30 * 60_000, porModelo: true });
    expect(efeito?.circuito).toBeUndefined();
    expect(efeito?.ultimoErro).toBe('401 · a chave não tem a permissão text_to_speech: libere essa permissão na chave, no site do provedor, ou use uma chave sem restrição');
  });

  it('403 (modelo fora do plano, escopo): só espera, não desliga a conta', () => {
    const efeito = efeitoNaConta({ ...base, classe: 'auth', status: 403, renovaEm: null });
    expect(efeito).toMatchObject({ status: 'cooldown', cooldownAte: AGORA + 30 * 60_000, porModelo: true });
    expect(efeito?.circuito).toBeUndefined();
  });

  it('5xx: só anota até a 3ª falha seguida, aí abre o circuito', () => {
    expect(efeitoNaConta({ ...base, classe: '5xx', status: 500, renovaEm: null, falhasSeguidas: 2 })).toEqual({ ultimoErro: '500 · Individual quota reached' });
    expect(efeitoNaConta({ ...base, classe: '5xx', status: 500, renovaEm: null, falhasSeguidas: 3 })).toMatchObject({ circuito: 'open' });
    expect(efeitoNaConta({ ...base, classe: '5xx', status: 500, renovaEm: null, falhasSeguidas: 3 })?.porModelo).toBeUndefined();
  });

  it('erro do pedido não mexe na conta', () => {
    expect(efeitoNaConta({ ...base, classe: 'client', status: 400, renovaEm: null })).toBeNull();
  });
});

describe('repeteNaMesmaConta', () => {
  const base = { classe: '5xx' as const, feitas: 0, permitidas: 1, circuitoAbriu: false };
  it('repete 5xx enquanto houver novas tentativas', () => {
    expect(repeteNaMesmaConta(base)).toBe(true);
    expect(repeteNaMesmaConta({ ...base, feitas: 1 })).toBe(false);
    expect(repeteNaMesmaConta({ ...base, permitidas: 0 })).toBe(false);
  });
  it('não repete tempo esgotado, cota, credencial nem contexto; circuito aberto encerra', () => {
    for (const classe of ['timeout', 'quota', 'auth', 'context', 'client'] as const) expect(repeteNaMesmaConta({ ...base, classe })).toBe(false);
    expect(repeteNaMesmaConta({ ...base, circuitoAbriu: true })).toBe(false);
  });
});

describe('mensagem do provedor para ler', () => {
  it('tira o [status] e o JSON que o motor do 9router devolve', () => {
    expect(legivel('[429]: {"type":"error","error":{"type":"api_error","message":"Rate limit reached for requests"}}')).toBe('Rate limit reached for requests');
    expect(legivel('[400]: {"error":"prompt is too long"}')).toBe('prompt is too long');
    expect(legivel('Upstream: {"message":"quota exceeded"}')).toBe('Upstream: quota exceeded');
  });

  it('tira o detail.message do ElevenLabs', () => {
    expect(legivel('[400]: {"detail":{"status":"voice_not_found","message":"A voice with this id was not found."}}')).toBe('A voice with this id was not found.');
    expect(legivel('[422]: {"detail":"text is required"}')).toBe('text is required');
  });

  it('em inglês, a permissão e o último erro da conta', () => {
    expect(mensagemLegivel('The API key you used is missing the permission voices_read to execute this operation.', 'en')).toMatch(/^the key lacks the permission voices_read: /);
    const efeito = efeitoNaConta({ classe: 'auth', status: 401, mensagem: 'Invalid key', agora: 0, esperaMaximaMin: 30, renovaEm: null, falhasSeguidas: 1, fuso: 'UTC', idioma: 'en' });
    expect(efeito?.ultimoErro).toBe('401 · Invalid key (credential refused; sign in to the account again)');
  });

  it('permissão que falta na chave vira o que fazer, no idioma pedido', () => {
    const esperado = (p: string) => `a chave não tem a permissão ${p}: libere essa permissão na chave, no site do provedor, ou use uma chave sem restrição`;
    expect(legivel('The API key you used is missing the permission voices_read to execute this operation.')).toBe(esperado('voices_read'));
    expect(legivel('[401]: {"detail":{"status":"missing_permissions","message":"The API key you used is missing the permission speech_to_text to execute this operation."}}')).toBe(esperado('speech_to_text'));
    expect(legivel('[401]: {"error":{"message":"You have insufficient permissions for this operation. Missing scopes: api.model.read. Check that you have the correct role."}}')).toBe(esperado('api.model.read'));
  });

  it('o que não tem esse formato fica como veio', () => {
    expect(legivel('sem resposta em 30 s')).toBe('sem resposta em 30 s');
    expect(legivel('[502]: {quebrado')).toBe('{quebrado');
    expect(legivel('')).toBe('');
  });
});
