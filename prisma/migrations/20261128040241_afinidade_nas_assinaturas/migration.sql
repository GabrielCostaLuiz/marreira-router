-- Afinidade de sessão ligada nas assinaturas (provedor de login, `kind = 'oauth'`): a mesma sessão fica na mesma conta e
-- reaproveita o cache de prompt do provedor. Sem ela, a estratégia trocava a conta no meio da sessão (a primeira
-- resposta demorava segundos a mais num contexto grande e a escrita do cache era paga de novo). Decisão do Paulo em
-- 27/11/2026: vale também para os provedores que já existem. Os novos nascem assim pelo `garantirProvedorDoCatalogo`.
UPDATE "Provider" SET "sticky" = true WHERE "kind" = 'oauth' AND "sticky" = false;
