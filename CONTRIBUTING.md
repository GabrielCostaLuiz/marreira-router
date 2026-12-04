# Contributing

Thanks for helping. Issues and pull requests are welcome in English or Portuguese.

## Run it

```bash
pnpm install
cp .env.example .env   # fill MR_MASTER_KEY: openssl rand -base64 32
pnpm db:up             # Postgres on 127.0.0.1:55440
pnpm db:migrate
pnpm dev               # http://localhost:20140
```

Node ≥ 24.14 and pnpm 11 (`corepack enable` picks the right one). `pnpm demo:semear` fills the **test** database with a
demo; point a `next start` at it to look at the screens with data.

## Before opening a pull request

`pnpm verificar` (typecheck + lint + tests) must pass: it is what CI runs, plus `pnpm build`. Tests ending in
`.server.test.ts` use a real Postgres, in a database of their own (`mrouter_teste`, created automatically). No test calls a
real provider: `src/upstream/teste/provedor-falso.ts` is a local fake one.

- **One change per commit.** Conventional commits; the subject line in unaccented Portuguese (`fix(proxy): …`) or in English.
- A fix comes with the test that would have caught it.
- Docs change in the same commit as the behavior they describe.
- A change a user or operator can see gets a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md) and in
  [CHANGELOG.pt-BR.md](CHANGELOG.pt-BR.md), in the same commit.

## House rules

Most of these are enforced by tests that read the source; the failure message tells which one.

| Rule | Where it is checked |
|---|---|
| `src/engine/` is pure: no `node:*`, Prisma, Next or `fetch` | `src/engine/pureza.test.ts` |
| Server-side caches, queues and counters go through `unicoNoProcesso` | `src/server/unico.test.ts` |
| Text people read comes from the dictionary, never loose in a component or in the server | `src/i18n/texto-solto.test.ts`, `src/i18n/texto-no-servidor.test.ts` |
| Lists of options use `Seletor`, not `<select>` or `<datalist>` | `src/components/seletor.test.ts` |
| Confirmations and results use our dialog, not `confirm`/`alert` | `src/components/padrao-de-modais.test.ts` |
| Calls to the server go through `useEnvio`/`tentar` | `src/components/envio.test.ts` |
| Every screen has a `loading.tsx` | `src/app/(painel)/esqueletos.test.ts` |
| Log only through `src/lib/log.ts`; never log a secret | review |

### The copied engine (`vendor/9router/`)

Never edit it by hand. A new version comes through `node scripts/sync-9router.mjs --ref <tag>`; a fix to its code becomes a
`vendor/patches/NNN-*.patch` (applied in order by the sync, which fails if one no longer fits); our own behavior is an adapter
in `src/upstream/`. If the fix is useful to 9router itself, consider sending it there too.

### Languages

Texts live in `src/i18n/`, one file per area: `pt/<area>.ts` is the source (and the type), `en/<area>.ts` is declared with
`satisfies`, so a missing key does not compile. Messages with a variable or a plural are functions.

To add a language: add its code to `IDIOMAS` in `src/i18n/idioma.ts`, copy `src/i18n/en/` to the new folder and translate, then
add the language to each `src/i18n/<area>.ts` table. The compiler lists everything that is missing.

### Adding a provider

Providers come from the 9router registry, so a new one usually arrives with a sync. An OpenAI- or Anthropic-compatible
endpoint needs no code: **Providers & accounts → Connect provider → OpenAI- or Anthropic-compatible**.

## Security

Never open a public issue for a vulnerability: see [SECURITY.md](SECURITY.md).
