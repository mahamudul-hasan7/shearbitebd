import { createHmac, timingSafeEqual } from "node:crypto";
import { ApiError } from "@/lib/api";

export function requireAuthSecret(): string {
  const secret = process.env.OTP_SECRET;
  if (!secret || secret.length < 32) {
    throw new ApiError(503, "Authentication signing secret is not configured. Contact the project operator.");
  }
  return secret;
}

export function hmacDigest(purpose: string, value: string): string {
  return createHmac("sha256", requireAuthSecret()).update(`${purpose}|${value}`).digest("hex");
}

export function constantTimeEqualText(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function signPayload<T extends object>(purpose: string, payload: T): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = createHmac("sha256", requireAuthSecret()).update(`${purpose}|${body}`).digest("base64url");
  return `${body}.${signature}`;
}

export function verifySignedPayload<T extends object>(purpose: string, token: string | undefined): T | undefined {
  if (!token) return undefined;
  const parts = token.split(".");
  if (parts.length !== 2) return undefined;
  const [body, sig] = parts;
  if (!body || !sig) return undefined;
  let expectedSig: string;
  try {
    expectedSig = createHmac("sha256", requireAuthSecret()).update(`${purpose}|${body}`).digest("base64url");
  } catch {
    return undefined;
  }
  if (!constantTimeEqualText(sig, expectedSig)) return undefined;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T & { exp?: unknown };
    if (typeof parsed.exp === "number" && Date.now() > parsed.exp) return undefined;
    return parsed;
  } catch {
    return undefined;
  }
}
