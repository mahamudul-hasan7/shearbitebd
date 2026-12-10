-- AlterTable
ALTER TABLE "claims" ADD COLUMN     "volunteerLatitude" DOUBLE PRECISION,
ADD COLUMN     "volunteerLongitude" DOUBLE PRECISION,
ADD COLUMN     "volunteerLocationAt" TIMESTAMP(3);
