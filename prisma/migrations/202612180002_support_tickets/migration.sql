CREATE TABLE "support_tickets" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "category" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "referenceId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reply" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "resolvedById" TEXT REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "support_resolution" CHECK (
    ("reply" IS NULL AND "resolvedAt" IS NULL) OR
    ("reply" IS NOT NULL AND "resolvedAt" IS NOT NULL)
  )
);
CREATE INDEX "support_tickets_userId_createdAt_idx" ON "support_tickets"("userId", "createdAt");
CREATE INDEX "support_tickets_resolvedAt_createdAt_idx" ON "support_tickets"("resolvedAt", "createdAt");

-- Recover prior user receipts, leaving notification history intact.
-- Legacy references are already part of the stored message.
WITH receipts AS (
  SELECT substring(n.title FROM '^Support ticket (SUP-[0-9A-F]{8}): ') AS code,
         n.id, n."userId", n.title, n.message, n."createdAt"
  FROM notifications n
  JOIN users u ON u.id = n."userId"
  WHERE n.type = 'SYSTEM' AND u."deletedAt" IS NULL
    AND n.title ~ '^Support ticket SUP-[0-9A-F]{8}: '
)
INSERT INTO "support_tickets" ("id", "userId", "category", "subject", "message", "createdAt")
SELECT CASE WHEN row_number() OVER (PARTITION BY code ORDER BY "createdAt", id) = 1
            THEN code ELSE code || '-' || id END,
       "userId", split_part(message, ': ', 1),
       regexp_replace(title, '^Support ticket SUP-[0-9A-F]{8}: ', ''),
       regexp_replace(message, '^[A-Z]+: ', ''), "createdAt"
FROM receipts;
