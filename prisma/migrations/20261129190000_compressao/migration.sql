-- Compressor: o que cada pedido economizou, os tokens de ESCRITA de cache e a política do combo. Tudo aditivo (aceita
-- nulo ou tem padrão): a versão anterior segue lendo e gravando durante o deploy sem queda.
ALTER TABLE "RequestLog" ADD COLUMN "cacheWriteTokens" INTEGER,
ADD COLUMN "savedTokens" INTEGER,
ADD COLUMN "savedEquivUsd" DECIMAL(14,6),
ADD COLUMN "compression" JSONB;

ALTER TABLE "UsageDaily" ADD COLUMN "cacheWriteTokens" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN "savedTokens" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN "savedEquivUsd" DECIMAL(14,6) NOT NULL DEFAULT 0;

ALTER TABLE "Combo" ADD COLUMN "options" JSONB NOT NULL DEFAULT '{}';
