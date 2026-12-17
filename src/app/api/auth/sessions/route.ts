import { REVIEW_COOKIE, reviewProof } from "@/lib/auth/google-review";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ApiError, apiError } from "@/lib/api";
import { currentAuth } from "@/lib/auth/server";
import {
  listUserSessions,
  revokeOtherUserSessions,
  revokeUserSessionById,
  SESSION_COOKIE,
} from "@/lib/auth/session-store";
import { isGoogleOAuthConfigured } from "@/lib/auth/google-oauth";
import { isEmailDeliveryConfigured } from "@/lib/auth/mailer";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const auth = await currentAuth();
    if (!auth) throw new ApiError(401, "অনুগ্রহ করে লগইন করুন।");
    const jar = await cookies();
    const token = jar.get(SESSION_COOKIE)?.value;
    const [sessions, row] = await Promise.all([
      listUserSessions(auth.user.id, token),
      prisma.user.findUnique({
        where: { id: auth.user.id },
        select: { emailVerifiedAt: true, googleSub: true, password: true, passwordUpdatedAt: true },
      }),
    ]);

    return NextResponse.json(
      {
        sessions,
        security: {
          emailVerified: Boolean(row?.emailVerifiedAt),
          emailVerifiedAt: row?.emailVerifiedAt?.toISOString() ?? null,
          googleConnected: Boolean(row?.googleSub),
          hasPassword: Boolean(row?.password),
          passwordUpdatedAt: row?.passwordUpdatedAt?.toISOString() ?? null,
          emailOtpEnabled: isEmailDeliveryConfigured(),
          googleEnabled: isGoogleOAuthConfigured(),
          verifiedAction: reviewProof(jar.get(REVIEW_COOKIE)?.value, token)?.action ?? null,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await currentAuth();
    if (!auth) throw new ApiError(401, "অনুগ্রহ করে লগইন করুন।");
    const url = new URL(request.url);
    const scope = url.searchParams.get("scope");
    const targetId = url.searchParams.get("id");
    const jar = await cookies();
    const token = jar.get(SESSION_COOKIE)?.value;

    if (scope === "others") {
      const revoked = await revokeOtherUserSessions(auth.user.id, token);
      return NextResponse.json({ revoked }, { headers: { "Cache-Control": "no-store" } });
    }
    if (!targetId) throw new ApiError(400, "সেশন আইডি দিন।");
    const removed = await revokeUserSessionById(auth.user.id, targetId);
    if (!removed) throw new ApiError(404, "সেশনটি পাওয়া যায়নি।");
    return NextResponse.json({ revoked: 1 }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiError(error);
  }
}
