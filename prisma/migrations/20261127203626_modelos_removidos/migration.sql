-- AlterTable
ALTER TABLE "Provider" ADD COLUMN     "hiddenModels" TEXT[] DEFAULT ARRAY[]::TEXT[];
