ALTER TABLE "users" ADD COLUMN "deactivatedAt" TIMESTAMP(3);
ALTER TYPE "UserAccessAction" ADD VALUE 'DEACTIVATE';
ALTER TYPE "UserAccessAction" ADD VALUE 'REACTIVATE';

-- Earlier removals released email and phone but kept Google IDs.
UPDATE "users" SET "googleSub" = NULL
WHERE "deletedAt" IS NOT NULL AND "googleSub" IS NOT NULL;
