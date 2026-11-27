// Gravação do estado vivo em série: com duas gravações da mesma conta ao mesmo tempo, a mais velha podia chegar por
// último e ficar no banco. A segunda só começa quando a primeira termina, e quem chama espera as duas.
import { describe, expect, it } from 'vitest';
import { EstadoVivo } from './estado';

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
