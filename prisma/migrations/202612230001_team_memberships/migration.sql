-- Existing roster rows do not grant access. An owner must invite an account.
ALTER TABLE "ngo_team_members" ADD COLUMN "memberUserId" TEXT;
ALTER TABLE "ngo_team_members" ADD CONSTRAINT "ngo_team_members_memberUserId_fkey"
  FOREIGN KEY ("memberUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE UNIQUE INDEX "ngo_team_members_ngoProfileId_memberUserId_key" ON "ngo_team_members"("ngoProfileId","memberUserId");
CREATE INDEX "ngo_team_members_memberUserId_status_idx" ON "ngo_team_members"("memberUserId","status");
ALTER TABLE "claims" ADD COLUMN "reservedByUserId" TEXT;
ALTER TABLE "distribution_records" ADD COLUMN "recordedByUserId" TEXT;
