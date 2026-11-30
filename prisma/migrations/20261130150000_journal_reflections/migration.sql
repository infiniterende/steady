-- "Reflect on my week / month": the latest reflection per period.
-- CreateEnum
CREATE TYPE "ReflectionPeriod" AS ENUM ('WEEK', 'MONTH');

-- CreateTable
CREATE TABLE "JournalReflection" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "period" "ReflectionPeriod" NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "entryCount" INTEGER NOT NULL,
    "headline" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "highlights" TEXT[],
    "question" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JournalReflection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "JournalReflection_userId_period_key" ON "JournalReflection"("userId", "period");

-- AddForeignKey
ALTER TABLE "JournalReflection" ADD CONSTRAINT "JournalReflection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Row-level security, as for every other table (see 20261102130000_row_level_security).
ALTER TABLE "JournalReflection" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF to_regprocedure('auth.uid()') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    RAISE NOTICE 'Supabase auth schema not found: skipping owner-only policy.';
    RETURN;
  END IF;
  DROP POLICY IF EXISTS "owner only" ON "JournalReflection";
  CREATE POLICY "owner only" ON "JournalReflection" FOR ALL TO authenticated
    USING ((SELECT auth.uid()) = "userId")
    WITH CHECK ((SELECT auth.uid()) = "userId");
END $$;
