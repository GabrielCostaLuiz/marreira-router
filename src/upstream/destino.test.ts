// Destino de rede posto por quem configura: nunca para dentro do servidor (SSRF), a não ser liberado pela instância.
import { afterEach, describe, expect, it } from 'vitest';
import { destinoLiberado, esquecerDestinos, motivoDoDestino, problemaNaFormaDoDestino, problemaNoDestino } from './destino';

const original = process.env.MR_DESTINOS_INTERNOS;
afterEach(() => {
  process.env.MR_DESTINOS_INTERNOS = original;
  esquecerDestinos();
});

describe('forma do endereço', () => {
  it.each([
    ['https://api.exemplo.com/v1', null],
    ['https://api.exemplo.com/v1?api-version=2024', null],
    ['ftp://api.exemplo.com', 'http(s)'],
    ['https://usuario:senha@api.exemplo.com/v1', 'usuário e senha'],
    // O `#` enganava a montagem do `/models`: `…/painel#/chat/completions` virava `…/painel#/models`.
    ['http://api.exemplo.com/painel#/chat/completions', '"#"'],
    ['não é url', 'inválido'],
  ])('%s', (url, trecho) => {
    const problema = problemaNaFormaDoDestino(url);
    if (trecho === null) expect(problema).toBeNull();
    else expect(motivoDoDestino(problema!, 'pt-BR')).toContain(trecho);
  });
});

describe('destino interno', () => {
  it.each(['http://127.0.0.1:8080', 'http://localhost:11434', 'http://10.90.20.5:20140', 'http://169.254.169.254/latest', 'http://[::1]:3000', 'http://servico.internal'])(
    'recusa %s',
    async (url) => {
      process.env.MR_DESTINOS_INTERNOS = '';
      expect(await problemaNoDestino(url)).toMatchObject({ codigo: 'interno' });
    },
  );

  it('endereço público passa (literal, sem depender do DNS)', async () => {
    process.env.MR_DESTINOS_INTERNOS = '';
    expect(await problemaNoDestino('https://8.8.8.8/v1')).toBeNull();
  });

  it('a lista da instância libera o servidor local de verdade, por host ou por host e porta', async () => {
    process.env.MR_DESTINOS_INTERNOS = 'ollama, 192.168.0.10:11434';
    expect(await problemaNoDestino('http://ollama:11434/v1')).toBeNull();
    expect(await problemaNoDestino('http://192.168.0.10:11434')).toBeNull();
    const problema = await problemaNoDestino('http://192.168.0.10:22');
    expect(motivoDoDestino(problema!, 'pt-BR')).toContain('192.168.0.10:22 é interno');
    expect(motivoDoDestino(problema!, 'en')).toContain('192.168.0.10:22 is internal');
  });

  it('liberado por porta: a porta padrão do esquema conta', () => {
    expect(destinoLiberado(new URL('http://meu-host/v1'), ['meu-host:80'])).toBe(true);
    expect(destinoLiberado(new URL('https://meu-host/v1'), ['meu-host:80'])).toBe(false);
    expect(destinoLiberado(new URL('http://[::1]:8080'), ['[::1]:8080'])).toBe(true);
  });
});
