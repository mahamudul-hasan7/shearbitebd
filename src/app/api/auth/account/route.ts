import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ApiError, apiError, object, requireAuth } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { activity, changeOwnAccess } from "@/lib/db/account-lifecycle";
import { verifyPassword } from "@/lib/auth/password";
import { SESSION_COOKIE, tokenHash } from "@/lib/auth/session-store";
import { REVIEW_COOKIE, reviewProof } from "@/lib/auth/google-review";
import { clearGoogleTransientCookie, GOOGLE_PENDING_COOKIE, GOOGLE_STATE_COOKIE } from "@/lib/auth/google-oauth";

async function owner() {
  const { user } = await requireAuth();
  if (user.role === "ADMIN") throw new ApiError(403, "Admin accounts cannot be changed here.");
  return user;
}

export async function GET() {
  try {
    const user = await owner();
    return NextResponse.json(await activity(prisma, user.id), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await owner();
    const jar = await cookies();
    const token = jar.get(SESSION_COOKIE)?.value;
    if (!token) throw new ApiError(401, "Please log in to continue.");
    const body = object(await request.json());
    const { action, confirmation, password } = body;
    if ("id" in body || "userId" in body || (action !== "DELETE" && action !== "DEACTIVATE") || confirmation !== action)
      throw new ApiError(422, "Confirm the account action.");

    const proof = reviewProof(jar.get(REVIEW_COOKIE)?.value, token);
    if (body.method === "google" && proof?.action === action) {
      await changeOwnAccess(user.id, tokenHash(token), action, { googleSub: proof.sub });
    } else if (body.method === "password" && user.password && typeof password === "string" &&
      password.length <= 256 && (await verifyPassword(password, user.password)).valid) {
      await changeOwnAccess(user.id, tokenHash(token), action, { passwordHash: user.password });
    } else {
      throw new ApiError(403, body.method === "password" ? "Incorrect password." : "Verify your identity again.");
    }

    const response = NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
    for (const name of [SESSION_COOKIE, REVIEW_COOKIE, GOOGLE_PENDING_COOKIE, GOOGLE_STATE_COOKIE])
      clearGoogleTransientCookie(response, name);
    return response;
  } catch (error) {
    return apiError(error);
  }
}
