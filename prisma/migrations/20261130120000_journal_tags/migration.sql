-- Theme tags on journal entries (see THEMES in src/lib/journal.ts).
ALTER TABLE "JournalEntry" ADD COLUMN "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];
