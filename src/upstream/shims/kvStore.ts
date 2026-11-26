// Adaptador do `makeKv(scope)` do 9router (`src/lib/db/helpers/kvStore.js`): chave-valor por escopo, usado pelo motor
// para guardar, por exemplo, as assinaturas de pensamento do Gemini entre requisições. Aqui vai para a tabela
// `KvEntry` do Postgres. O motor chama `makeKv` no carregamento do módulo: nada toca o banco antes do primeiro uso.
import { db } from '@/server/db';

export type BackendKv = {
  ler(scope: string, key: string): Promise<string | null>;
  lerTodos(scope: string): Promise<Array<{ key: string; value: string }>>;
  gravar(scope: string, pares: Array<{ key: string; value: string }>): Promise<void>;
  apagar(scope: string, key?: string): Promise<void>;
};

const backendPostgres: BackendKv = {
  async ler(scope, key) {
    const linha = await db().kvEntry.findUnique({ where: { scope_key: { scope, key } } });
    return linha?.value ?? null;
  },
  lerTodos(scope) {
    return db().kvEntry.findMany({ where: { scope }, select: { key: true, value: true } });
  },
  async gravar(scope, pares) {
    await db().$transaction(
      pares.map(({ key, value }) =>
        db().kvEntry.upsert({ where: { scope_key: { scope, key } }, create: { scope, key, value }, update: { value } }),
      ),
    );
  },
  async apagar(scope, key) {
    await db().kvEntry.deleteMany({ where: key === undefined ? { scope } : { scope, key } });
  },
};

/** Backend em memória: usado nos testes do motor (sem Postgres). */
export function backendEmMemoria(): BackendKv {
  const mapa = new Map<string, string>();
  const k = (scope: string, key: string) => `${scope} ${key}`;
  return {
    async ler(scope, key) {
      return mapa.get(k(scope, key)) ?? null;
    },
    async lerTodos(scope) {
      return [...mapa.entries()].filter(([chave]) => chave.startsWith(`${scope} `)).map(([chave, value]) => ({ key: chave.slice(scope.length + 1), value }));
    },
    async gravar(scope, pares) {
      for (const { key, value } of pares) mapa.set(k(scope, key), value);
    },
    async apagar(scope, key) {
      for (const chave of [...mapa.keys()]) if (key === undefined ? chave.startsWith(`${scope} `) : chave === k(scope, key)) mapa.delete(chave);
    },
  };
}

let backend: BackendKv = backendPostgres;

export function definirBackendKv(novo: BackendKv): void {
  backend = novo;
}

function lerJson(texto: string | null, reserva: unknown): unknown {
  if (texto === null) return reserva;
  try {
    return JSON.parse(texto);
  } catch {
    return reserva;
  }
}

export function makeKv(scope: string) {
  return {
    async get(key: string, fallback: unknown = null) {
      return lerJson(await backend.ler(scope, key), fallback);
    },
    async getAll() {
      const saida: Record<string, unknown> = {};
      for (const { key, value } of await backend.lerTodos(scope)) saida[key] = lerJson(value, null);
      return saida;
    },
    async set(key: string, value: unknown) {
      await backend.gravar(scope, [{ key, value: JSON.stringify(value) }]);
    },
    async setMany(obj: Record<string, unknown>) {
      await backend.gravar(scope, Object.entries(obj).map(([key, value]) => ({ key, value: JSON.stringify(value) })));
    },
    async remove(key: string) {
      await backend.apagar(scope, key);
    },
    async clear() {
      await backend.apagar(scope);
    },
  };
}
