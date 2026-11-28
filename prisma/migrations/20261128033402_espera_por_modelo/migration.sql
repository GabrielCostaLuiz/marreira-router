-- AlterTable
ALTER TABLE "Account" ADD COLUMN     "modelCooldowns" JSONB NOT NULL DEFAULT '{}';
