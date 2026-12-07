-- CreateTable
CREATE TABLE "StatsDaily" (
    "day" DATE NOT NULL,
    "keyId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "providerId" TEXT NOT NULL DEFAULT '',
    "exato" BOOLEAN NOT NULL DEFAULT true,
    "requests" INTEGER NOT NULL DEFAULT 0,
    "ok" INTEGER NOT NULL DEFAULT 0,
    "blocked" INTEGER NOT NULL DEFAULT 0,
    "fallbacks" INTEGER NOT NULL DEFAULT 0,
    "attemptFailures" INTEGER NOT NULL DEFAULT 0,
    "inputTokens" BIGINT NOT NULL DEFAULT 0,
    "outputTokens" BIGINT NOT NULL DEFAULT 0,
    "cachedTokens" BIGINT NOT NULL DEFAULT 0,
    "cacheWriteTokens" BIGINT NOT NULL DEFAULT 0,
    "savedTokens" BIGINT NOT NULL DEFAULT 0,
    "costUsd" DECIMAL(14,6) NOT NULL DEFAULT 0,
    "equivUsd" DECIMAL(14,6) NOT NULL DEFAULT 0,
    "savedEquivUsd" DECIMAL(14,6) NOT NULL DEFAULT 0,
    "latencySumMs" BIGINT NOT NULL DEFAULT 0,
    "latencyHist" INTEGER[] DEFAULT ARRAY[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]::INTEGER[],
    "ttftSumMs" BIGINT NOT NULL DEFAULT 0,
    "ttftCount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "StatsDaily_pkey" PRIMARY KEY ("day","keyId","accountId","model","endpoint")
);

-- CreateIndex
CREATE INDEX "StatsDaily_providerId_day_idx" ON "StatsDaily"("providerId", "day");

-- CreateIndex
CREATE INDEX "StatsDaily_day_idx" ON "StatsDaily"("day");

-- Preenchimento do que já existe. SÓ SOMA: nada é apagado nem alterado nas outras tabelas, e `ON CONFLICT DO NOTHING`
-- deixa a migração repetível. O dia é o da instância (`Settings.prefs.tz`, padrão UTC), como no UsageDaily; `RequestLog.at`
-- é `timestamp` sem fuso guardando UTC, por isso o `AT TIME ZONE 'UTC'` antes do fuso da instância.
--
-- 1) Dias com registro detalhado → linhas exatas (sucesso, falhas, latência, rota).
--    O primeiro dia do registro só vale se nada foi apagado antes dele (se o UsageDaily tem dia anterior, a faxina já cortou
--    esse dia no meio e ele fica para o UsageDaily).
-- 2) Dias mais antigos → linhas derivadas do UsageDaily (`exato` = false): só pedidos, tokens e custo.
--
-- Faixas de latência (ms): 50, 100, 200, 400, 800, 1500, 3000, 6000, 10000, 20000, 40000, 80000, 160000 — as mesmas de
-- `src/lib/histograma.ts`. `width_bucket` devolve 0 abaixo de 50 e 13 de 160000 para cima.
WITH cfg AS (
  SELECT coalesce(nullif((SELECT data->'prefs'->>'tz' FROM "Settings" WHERE id = 1), ''), 'UTC') AS tz
), primeiro AS (
  SELECT CASE
           WHEN m.dia IS NULL THEN NULL
           WHEN EXISTS (SELECT 1 FROM "UsageDaily" u WHERE u.day < m.dia) THEN m.dia + 1
           ELSE m.dia
         END AS dia
  FROM (SELECT ((min(r.at) AT TIME ZONE 'UTC') AT TIME ZONE (SELECT tz FROM cfg))::date AS dia FROM "RequestLog" r) m
), base AS (
  SELECT ((r.at AT TIME ZONE 'UTC') AT TIME ZONE (SELECT tz FROM cfg))::date AS day,
         coalesce(r."keyId", '') AS "keyId",
         coalesce(r."servedAccountId", '') AS "accountId",
         CASE WHEN r."servedAccountId" IS NULL THEN '' ELSE coalesce(r."servedModel", '') END AS model,
         r.endpoint AS endpoint,
         coalesce(a."providerId", '') AS "providerId",
         1 AS req,
         (r.status BETWEEN 200 AND 299)::int AS ok,
         (r."blockReason" IS NOT NULL AND left(r."blockReason", 6) <> 'falha_' AND r."blockReason" NOT IN ('sem_rota', 'conta_ocupada'))::int AS blocked,
         (r.status BETWEEN 200 AND 299 AND EXISTS (SELECT 1 FROM "RequestAttempt" t WHERE t."requestId" = r.id AND t.outcome = 'failed'))::int AS fallbacks,
         0 AS af,
         coalesce(r."inputTokens", 0)::bigint AS inp,
         coalesce(r."outputTokens", 0)::bigint AS outp,
         coalesce(r."cachedTokens", 0)::bigint AS cached,
         coalesce(r."cacheWriteTokens", 0)::bigint AS cwrite,
         coalesce(r."savedTokens", 0)::bigint AS saved,
         coalesce(r."costUsd", 0) AS cost,
         coalesce(r."equivUsd", 0) AS equiv,
         coalesce(r."savedEquivUsd", 0) AS "savedEquiv",
         r."latencyMs"::bigint AS lat,
         width_bucket(r."latencyMs", ARRAY[50, 100, 200, 400, 800, 1500, 3000, 6000, 10000, 20000, 40000, 80000, 160000]) AS faixa,
         r."ttftMs"::bigint AS ttft
  FROM "RequestLog" r LEFT JOIN "Account" a ON a.id = r."servedAccountId"
  UNION ALL
  SELECT ((r.at AT TIME ZONE 'UTC') AT TIME ZONE (SELECT tz FROM cfg))::date,
         coalesce(r."keyId", ''), t."accountId", t.model, r.endpoint, coalesce(a."providerId", ''),
         0, 0, 0, 0, 1,
         0, 0, 0, 0, 0, 0, 0, 0,
         0, NULL, NULL
  FROM "RequestAttempt" t JOIN "RequestLog" r ON r.id = t."requestId" LEFT JOIN "Account" a ON a.id = t."accountId"
  WHERE t.outcome = 'failed'
)
INSERT INTO "StatsDaily" ("day", "keyId", "accountId", "model", "endpoint", "providerId", "exato", "requests", "ok", "blocked", "fallbacks", "attemptFailures",
                          "inputTokens", "outputTokens", "cachedTokens", "cacheWriteTokens", "savedTokens", "costUsd", "equivUsd", "savedEquivUsd",
                          "latencySumMs", "latencyHist", "ttftSumMs", "ttftCount")
SELECT b.day, b."keyId", b."accountId", b.model, b.endpoint, b."providerId", true,
       sum(b.req), sum(b.ok), sum(b.blocked), sum(b.fallbacks), sum(b.af),
       sum(b.inp), sum(b.outp), sum(b.cached), sum(b.cwrite), sum(b.saved), sum(b.cost), sum(b.equiv), sum(b."savedEquiv"),
       coalesce(sum(b.lat), 0),
       ARRAY[count(*) FILTER (WHERE b.faixa = 0), count(*) FILTER (WHERE b.faixa = 1), count(*) FILTER (WHERE b.faixa = 2), count(*) FILTER (WHERE b.faixa = 3),
             count(*) FILTER (WHERE b.faixa = 4), count(*) FILTER (WHERE b.faixa = 5), count(*) FILTER (WHERE b.faixa = 6), count(*) FILTER (WHERE b.faixa = 7),
             count(*) FILTER (WHERE b.faixa = 8), count(*) FILTER (WHERE b.faixa = 9), count(*) FILTER (WHERE b.faixa = 10), count(*) FILTER (WHERE b.faixa = 11),
             count(*) FILTER (WHERE b.faixa = 12), count(*) FILTER (WHERE b.faixa = 13)]::int[],
       coalesce(sum(b.ttft), 0), count(b.ttft)
FROM base b
WHERE b.day >= (SELECT dia FROM primeiro)
GROUP BY b.day, b."keyId", b."accountId", b.model, b.endpoint, b."providerId"
ON CONFLICT DO NOTHING;

WITH cfg AS (
  SELECT coalesce(nullif((SELECT data->'prefs'->>'tz' FROM "Settings" WHERE id = 1), ''), 'UTC') AS tz
), primeiro AS (
  SELECT CASE
           WHEN m.dia IS NULL THEN NULL
           WHEN EXISTS (SELECT 1 FROM "UsageDaily" u WHERE u.day < m.dia) THEN m.dia + 1
           ELSE m.dia
         END AS dia
  FROM (SELECT ((min(r.at) AT TIME ZONE 'UTC') AT TIME ZONE (SELECT tz FROM cfg))::date AS dia FROM "RequestLog" r) m
)
INSERT INTO "StatsDaily" ("day", "keyId", "accountId", "model", "endpoint", "providerId", "exato", "requests",
                          "inputTokens", "outputTokens", "cachedTokens", "cacheWriteTokens", "savedTokens", "costUsd", "equivUsd", "savedEquivUsd")
SELECT u.day, u."keyId", u."accountId", u.model, '', coalesce(a."providerId", ''), false, u.requests,
       u."inputTokens", u."outputTokens", u."cachedTokens", u."cacheWriteTokens", u."savedTokens", u."costUsd", u."equivUsd", u."savedEquivUsd"
FROM "UsageDaily" u LEFT JOIN "Account" a ON a.id = u."accountId"
WHERE u.day < coalesce((SELECT dia FROM primeiro), 'infinity'::date)
ON CONFLICT DO NOTHING;
