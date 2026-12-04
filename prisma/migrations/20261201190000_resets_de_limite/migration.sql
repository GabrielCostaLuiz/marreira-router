-- AlterTable
ALTER TABLE "Account" ADD COLUMN     "limitResets" JSONB,
ADD COLUMN     "resetRequestAt" TIMESTAMP(3),
ADD COLUMN     "resetRequestId" TEXT;
