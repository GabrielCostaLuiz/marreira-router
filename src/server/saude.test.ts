import { describe, expect, it } from 'vitest';
import { verificarSaude } from './saude';

const agora = () => new Date('2026-11-26T12:00:00.000Z');

describe('verificarSaude', () => {
  it('responde 200 com o corpo estável quando o banco responde', async () => {
    const { http, corpo } = await verificarSaude({ pingBanco: async () => 1, agora });
    expect(http).toBe(200);
    expect(corpo).toEqual({ status: 'ok', db: 'up', uptime: expect.any(Number), timestamp: '2026-11-26T12:00:00.000Z' });
  });

  it('responde 503 quando o banco falha', async () => {
    const { http, corpo } = await verificarSaude({ pingBanco: async () => Promise.reject(new Error('conexão recusada')), agora });
    expect(http).toBe(503);
    expect(corpo.status).toBe('erro');
    expect(corpo.db).toBe('down');
  });

  it('responde 503 quando o banco pendura além do limite, sem esperar por ele', async () => {
    const inicio = Date.now();
    const { http } = await verificarSaude({ pingBanco: () => new Promise(() => {}), limiteMs: 50, agora });
    expect(http).toBe(503);
    expect(Date.now() - inicio).toBeLessThan(1_000);
  });

  it('não expõe a mensagem de erro do banco no corpo', async () => {
    const { corpo } = await verificarSaude({ pingBanco: async () => Promise.reject(new Error('senha errada para mrouter')), agora });
    expect(JSON.stringify(corpo)).not.toContain('senha');
  });
});
