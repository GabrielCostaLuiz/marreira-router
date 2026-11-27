# Cópia do motor do 9router

Esta pasta contém partes do [9router](https://github.com/decolua/9router), © decolua, sob a licença MIT (arquivo
`LICENSE`, mantido como veio). A versão e o commit copiados estão em `UPSTREAM.json`.

- O que veio do upstream é **verbatim**: nenhum arquivo dele é editado à mão. Atualizar = `node scripts/sync-9router.mjs --ref <tag>`.
- Arquivos nossos dentro desta pasta (o sync preserva): `NOTICE.md`, `package.json`, `UPSTREAM.json` e
  `src/lib/db/helpers/kvStore.js` (adaptador do KV para o Postgres).
- Os logotipos dos provedores (`public/providers` do upstream, mesma licença; cada marca pertence ao dono dela) vão para
  `public/logos/` do app, com o mapa `src/lib/logos-dos-provedores.json`, ambos gerados pelo mesmo sync.
- Os demais pontos que o motor importa de fora (`@/lib/usageDb.js`, `@/lib/dataDir.js`) são resolvidos para
  `src/upstream/shims/` pelos aliases do `tsconfig.json`.
