-- AlterEnum
ALTER TYPE "CardType" ADD VALUE 'cloze';

-- AlterTable
ALTER TABLE "Flashcard"
  ADD COLUMN "suspended" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "lapses" INTEGER NOT NULL DEFAULT 0;
