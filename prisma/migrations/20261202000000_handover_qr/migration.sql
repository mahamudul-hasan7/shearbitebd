CREATE TYPE "HandoverMethod" AS ENUM ('OTP', 'QR');
ALTER TABLE "handover_challenges"
ADD COLUMN "qrTokenHash" TEXT,
ADD COLUMN "verifiedVia" "HandoverMethod";
