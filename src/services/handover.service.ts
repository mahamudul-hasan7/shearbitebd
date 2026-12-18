import { apiRequest } from "@/services/http";

export type HandoverKind = "PICKUP" | "DELIVERY";
export interface HandoverChallengeState {
  kind: HandoverKind;
  canIssue: boolean;
  opensAt?: string | null;
  issuedAt?: string;
  expiresAt?: string;
  consumedAt?: string;
  verifiedVia?: "OTP" | "QR" | null;
  attemptsRemaining: number;
  reissueAfter: string | null;
}
export const handoverService = {
  state: (claimId: string, options?: {signal?: AbortSignal}) => apiRequest<{ challenges: HandoverChallengeState[] }>(`/api/handovers?claimId=${encodeURIComponent(claimId)}`, {signal: options?.signal}),
  issue: (claimId: string, kind: HandoverKind) => apiRequest<{ code: string; qrPayload: string; expiresAt: string; reissueAfter: string }>("/api/handovers", { method: "POST", body: JSON.stringify({ action: "issue", claimId, kind }) }),
  verify: (claimId: string, kind: HandoverKind, code: string) => apiRequest<{ status: string }>("/api/handovers", { method: "POST", body: JSON.stringify({ action: "verify", claimId, kind, code }) }),
  verifyQr: (claimId: string, kind: HandoverKind, qrPayload: string) => apiRequest<{ status: string }>("/api/handovers", { method: "POST", body: JSON.stringify({ action: "verify", claimId, kind, qrPayload }) }),
};
