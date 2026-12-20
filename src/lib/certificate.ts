import { createHash } from "node:crypto";

export function computeCertificateDigest(
  donationId: string,
  claimId: string,
  meals: number,
  distributedAtIso: string,
): string {
  return createHash("sha256")
    .update(`${donationId}:${claimId}:${meals}:${distributedAtIso}`)
    .digest("hex")
    .slice(0, 16)
    .toUpperCase();
}

export function sanitizePdfText(value: string, fallback = "ShareBite BD Participant"): string {
  // Standard PDF Helvetica supports WinAnsi/ASCII; replace unsupported Unicode safely.
  const cleaned = value
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || fallback;
}
