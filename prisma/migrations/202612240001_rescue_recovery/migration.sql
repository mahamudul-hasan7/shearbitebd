ALTER TABLE "claims" ADD COLUMN "selfPickupById" TEXT,
    ADD COLUMN "dispatchRestartedAt" TIMESTAMP(3),
    ADD CONSTRAINT "claims_one_collector" CHECK ("selfPickupById" IS NULL OR "volunteerProfileId" IS NULL);
ALTER TABLE "notifications" ADD COLUMN "outreachKey" TEXT;
CREATE UNIQUE INDEX "notifications_outreachKey_key" ON "notifications"("outreachKey");
