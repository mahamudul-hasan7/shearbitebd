-- Existing posts have no retry key and remain independent.
ALTER TABLE "donations" ADD COLUMN "submissionKey" TEXT, ADD COLUMN "submissionHash" TEXT;
CREATE UNIQUE INDEX "donations_donorProfileId_submissionKey_key"
  ON "donations" ("donorProfileId", "submissionKey");

-- Freeze the best available historical address before future profile edits.
ALTER TABLE "distribution_records" ADD COLUMN "addressSnapshot" JSONB;
UPDATE "distribution_records" AS d
SET "addressSnapshot" = CASE
  WHEN c."deliveryAddressSnapshot"->>'id' = d."addressId"
    AND c."deliveryAddressSnapshot"->>'area' IS NOT NULL
    THEN c."deliveryAddressSnapshot"
  ELSE jsonb_build_object('id', a.id, 'addressLine', a."addressLine",
    'area', a.area, 'city', a.city)
  END
FROM "addresses" AS a, "claims" AS c
WHERE a.id = d."addressId" AND c.id = d."claimId";
