-- AlterTable: add column field to Card (default 'general' for existing rows)
ALTER TABLE "Card" ADD COLUMN "column" TEXT NOT NULL DEFAULT 'general';
