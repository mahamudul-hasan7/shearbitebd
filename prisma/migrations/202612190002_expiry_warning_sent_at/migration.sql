ALTER TABLE "donations" ADD COLUMN "expiryWarningSentAt" TIMESTAMP(3);
CREATE INDEX "donations_status_expiryWarningSentAt_idx" ON "donations"("status", "expiryWarningSentAt");
