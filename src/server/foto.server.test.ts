// A foto da instância é UMA por processo. No build do Next, a ação do painel que grava a configuração e o proxy que a
// lê recebem cada um a sua cópia deste módulo (ver `unico.ts`): com uma foto por cópia, `invalidarFoto()` não alcançava
// o proxy, e a mudança só valia quando o prazo de 10 s vencia. `vi.resetModules()` + `import()` cria a segunda cópia,
// como o build cria.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '@/server/db';

async function duasCopias() {
  vi.resetModules();
  const daAcao = await import('./foto');
  vi.resetModules();
  const doProxy = await import('./foto');
  return { daAcao, doProxy };
}

const gravarFuso = (tz: string) => db().settings.upsert({ where: { id: 1 }, create: { id: 1, data: { prefs: { tz } } }, update: { data: { prefs: { tz } } } });

beforeAll(async () => {
  await db().$executeRawUnsafe('TRUNCATE "Settings" RESTART IDENTITY CASCADE');
  await gravarFuso('America/Manaus');
});

afterAll(async () => {
  await db().$disconnect();
});

describe('foto com uma cópia do módulo por camada, como no build', () => {
  it('são mesmo duas cópias do módulo', async () => {
    const { daAcao, doProxy } = await duasCopias();
    expect(daAcao.obterFoto).not.toBe(doProxy.obterFoto);
  });

  it('a invalidação feita pela ação alcança a foto que o proxy lê', async () => {
    const { daAcao, doProxy } = await duasCopias();
    daAcao.invalidarFoto();
    const antes = await doProxy.obterFoto();
    expect(antes.configuracao.prefs.tz).toBe('America/Manaus');
    // Sem invalidar, o proxy segue com a foto guardada (é o cache funcionando).
    await gravarFuso('UTC');
    expect(await doProxy.obterFoto()).toBe(antes);
    // A ação invalida na cópia dela; o proxy, na dele, lê do banco de novo.
    daAcao.invalidarFoto();
    const depois = await doProxy.obterFoto();
    expect(depois).not.toBe(antes);
    expect(depois.configuracao.prefs.tz).toBe('UTC');
  });

  it('as duas cópias compartilham a mesma leitura em curso e a mesma foto guardada', async () => {
    const { daAcao, doProxy } = await duasCopias();
    daAcao.invalidarFoto();
    const [a, b] = await Promise.all([daAcao.obterFoto(), doProxy.obterFoto()]);
    expect(a).toBe(b);
    expect(await doProxy.obterFoto()).toBe(a);
  });

  it('leitura que começou antes da invalidação não vira a foto guardada', async () => {
    const { daAcao, doProxy } = await duasCopias();
    await gravarFuso('America/Manaus');
    daAcao.invalidarFoto();
    // O proxy começa a ler; no meio, a ação grava e invalida.
    const emCurso = doProxy.obterFoto();
    await gravarFuso('America/Sao_Paulo');
    daAcao.invalidarFoto();
    const nova = doProxy.obterFoto();
    expect(nova).not.toBe(emCurso);
    await emCurso;
    // Quem pedir depois recebe a leitura feita DEPOIS da gravação, nunca a que já estava a caminho.
    const guardada = await doProxy.obterFoto();
    expect(guardada).toBe(await nova);
    expect(guardada.configuracao.prefs.tz).toBe('America/Sao_Paulo');
  });
});
