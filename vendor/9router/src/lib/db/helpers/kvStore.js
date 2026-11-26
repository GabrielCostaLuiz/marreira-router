// ARQUIVO NOSSO, não é do upstream (o `scripts/sync-9router.mjs` preserva este arquivo, ver NOSSOS).
// O motor do 9router importa o `makeKv` daqui por caminho relativo; no 9router ele grava no SQLite, aqui no Postgres.
export { makeKv } from "@/upstream/shims/kvStore";
