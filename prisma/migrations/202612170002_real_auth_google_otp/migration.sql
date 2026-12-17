CREATE TYPE "OtpPurpose" AS ENUM ('REGISTER', 'PASSWORD_RESET', 'VERIFY_EMAIL');

ALTER TABLE "users"
  ADD COLUMN "googleSub" TEXT,
  ADD COLUMN "emailVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "passwordUpdatedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "users_googleSub_key" ON "users"("googleSub");

ALTER TABLE "auth_sessions"
  ADD COLUMN "userAgent" TEXT,
  ADD COLUMN "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE TABLE "email_otp_challenges" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "purpose" "OtpPurpose" NOT NULL,
  "codeHash" TEXT NOT NULL,
  "verificationTokenHash" TEXT,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "maxAttempts" INTEGER NOT NULL DEFAULT 5,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "verifiedAt" TIMESTAMP(3),
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "email_otp_challenges_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "email_otp_challenges_verificationTokenHash_key" ON "email_otp_challenges"("verificationTokenHash");
CREATE INDEX "email_otp_challenges_email_purpose_createdAt_idx" ON "email_otp_challenges"("email", "purpose", "createdAt");
CREATE INDEX "email_otp_challenges_expiresAt_idx" ON "email_otp_challenges"("expiresAt");
