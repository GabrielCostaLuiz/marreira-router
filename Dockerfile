# syntax=docker/dockerfile:1
# Imagem de produção do Marreira Router: Next.js standalone em Node 24, usuário não-root.
#
#   deps      → pnpm install (lockfile congelado)
#   build     → prisma generate + next build (webpack)
#   migrador  → `prisma migrate deploy`: aplica só as migrações pendentes; com drift ou erro, FALHA (nunca reseta). Também
#               redefine senha (scripts/redefinir-senha.sh)
#   app       → só o servidor standalone, os estáticos (.next/static e public/) e o worker do DeepSeek (o motor o carrega do disco em runtime)
#
# Uso: docker-compose.prod.yml + scripts/deploy.sh (ver README.pt-BR.md, "Produção").

ARG NODE_IMAGE=node:24-alpine

FROM ${NODE_IMAGE} AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /app

FROM base AS deps
# O postinstall roda `prisma generate`, que carrega o prisma.config.ts (e ele, o leitor de .env de tools/).
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts ./
COPY tools/arquivos-de-env.ts ./tools/
# Só o schema (o generate não lê migração): migração nova não invalida o cache do install.
COPY prisma/schema.prisma ./prisma/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm install --frozen-lockfile

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm exec prisma generate && pnpm build

FROM base AS migrador
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json prisma.config.ts tsconfig.json ./
COPY --chown=node:node tools/arquivos-de-env.ts ./tools/
COPY --chown=node:node prisma ./prisma
# A redefinição de senha (scripts/redefinir-senha.sh) roda daqui: a imagem da app não tem o código nem o tsx.
COPY --chown=node:node src ./src
COPY --chown=node:node scripts/redefinir-senha.ts ./scripts/
RUN ./node_modules/.bin/prisma generate
USER node
CMD ["./node_modules/.bin/prisma", "migrate", "deploy"]

FROM ${NODE_IMAGE} AS app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=20140 \
    HOSTNAME=0.0.0.0 \
    MR_DATA_DIR=/app/data
WORKDIR /app
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
# Estáticos servidos pela raiz (os logotipos dos provedores em /logos/): o standalone não leva o public/ sozinho.
COPY --from=build --chown=node:node /app/public ./public
# A licença e os avisos do que a imagem leva de terceiros (o motor do 9router vai dentro do bundle).
COPY --from=build --chown=node:node /app/LICENSE /app/THIRD_PARTY_NOTICES.md ./
COPY --from=build --chown=node:node /app/licenses ./licenses
COPY --from=build --chown=node:node /app/vendor/9router/LICENSE ./licenses/MIT-9router.txt
# O motor do 9router abre o worker do DeepSeek pelo caminho no disco (src/upstream/shims/dataDir.ts), fora do bundle.
COPY --from=build --chown=node:node /app/vendor/9router/open-sse/lib/deepseek-pow-worker.mjs /app/vendor/9router/open-sse/lib/deepseek-pow-hash.js ./vendor/9router/open-sse/lib/
# "type": "module" SÓ nesta pasta da imagem (só tem o worker e o hash): sem ele o Node avisa no log a cada worker. O
# package.json do vendor fica sem, de propósito: parte do motor é CommonJS.
RUN mkdir -p /app/data && chown node:node /app/data \
 && printf '{ "type": "module" }\n' > /app/vendor/9router/open-sse/lib/package.json
USER node
EXPOSE 20140
HEALTHCHECK --interval=30s --timeout=6s --start-period=40s --retries=3 \
  CMD wget -qO- http://127.0.0.1:20140/api/health >/dev/null || exit 1
CMD ["node", "server.js"]
