import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ROUTES } from "@/lib/routes";
import { currentAuth } from "./server";
import { SESSION_COOKIE, tokenHash } from "./session-store";
import { signPayload, verifySignedPayload } from "./signing";
import {
  clearGoogleTransientCookie, GOOGLE_STATE_COOKIE, requestOrigin, setCookieSecureFlag,
  type GoogleReview, type GoogleReviewAction,
} from "./google-oauth";

export const REVIEW_COOKIE = "sharebite.google_review";
const purpose = "google_review";
type Proof = { sessionHash: string; action: GoogleReviewAction; sub: string; exp: number };

export function reviewProof(cookie: string | undefined, sessionToken: string | undefined) {
  const proof = verifySignedPayload<Proof>(purpose, cookie);
  if (sessionToken && proof?.sessionHash === tokenHash(sessionToken) && proof.sub) return proof;
}

export async function beginReview(action: string | null): Promise<GoogleReview | undefined> {
  if (action !== "DELETE" && action !== "DEACTIVATE" && action !== "SET_PASSWORD") return;
  const auth = await currentAuth();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !auth?.user.googleConnected || auth.user.role === "ADMIN") return;
  const returnPath = auth.user.role === "DONOR" ? ROUTES.donor.settings
    : auth.user.role === "NGO" ? ROUTES.ngo.settings : ROUTES.volunteer.idCard;
  return { action, sessionHash: tokenHash(token), returnPath };
}

// A review never creates or switches sessions, links identities or performs deletion.
// Return to a confirmation screen even after successful Google verification.
export async function finishReview(request: Request, review: GoogleReview, sub?: string) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const auth = await currentAuth();
  const matched = token && tokenHash(token) === review.sessionHash && auth && sub &&
    await prisma.user.findFirst({
      where: { id: auth.user.id, isActive: true, deletedAt: null, googleSub: sub },
      select: { id: true },
    });
  const target = new URL(review.returnPath, requestOrigin(request));
  target.searchParams.set("accountReview", review.action);
  target.searchParams.set("verified", matched ? "yes" : "no");
  target.hash = "account-controls";
  const response = NextResponse.redirect(target);
  response.headers.set("Cache-Control", "no-store");
  clearGoogleTransientCookie(response, GOOGLE_STATE_COOKIE);
  if (matched && sub) {
    const proof = signPayload<Proof>(purpose, {
      sub, action: review.action, sessionHash: review.sessionHash, exp: Date.now() + 300_000,
    });
    response.cookies.set(REVIEW_COOKIE, proof, {
      httpOnly: true, secure: setCookieSecureFlag(), sameSite: "lax", path: "/", maxAge: 300,
    });
  } else {
    clearGoogleTransientCookie(response, REVIEW_COOKIE);
  }
  return response;
}
