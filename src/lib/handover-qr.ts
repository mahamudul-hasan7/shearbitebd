export type HandoverQrKind = "PICKUP" | "DELIVERY";
export interface HandoverQrProof { claimId: string; kind: HandoverQrKind; token: string; }

// A QR is a versioned, mission-bound credential, never arbitrary text containing
// six digits. Keep this parser shared by the scanner and the authenticated API.
const payloadPattern = /^sharebite:\/\/handover\/v1\/([A-Za-z0-9_-]{1,160})\/(PICKUP|DELIVERY)\/([A-Za-z0-9_-]{43})$/;
export function parseHandoverQr(value: string): HandoverQrProof | null {
  if (value.length > 260) return null;
  const match = payloadPattern.exec(value.trim());
  return match ? { claimId: match[1], kind: match[2] as HandoverQrKind, token: match[3] } : null;
}
export function handoverQrPayload(proof: HandoverQrProof): string {
  const value = `sharebite://handover/v1/${proof.claimId}/${proof.kind}/${proof.token}`;
  if (!parseHandoverQr(value)) throw new Error("Invalid handover QR details.");
  return value;
}
