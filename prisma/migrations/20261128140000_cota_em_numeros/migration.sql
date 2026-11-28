-- O usado e o total da janela de cota em números (ElevenLabs: créditos). Colunas que aceitam nulo: a versão anterior
-- segue lendo e gravando só o percentual durante o deploy sem queda.
ALTER TABLE "QuotaWindow" ADD COLUMN "used" DOUBLE PRECISION,
ADD COLUMN "total" DOUBLE PRECISION;
