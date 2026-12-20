import { REVIEW_COOKIE, reviewProof } from "@/lib/auth/google-review";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ApiError, apiError } from "@/lib/api";
import { currentAuth, readObjectBody } from "@/lib/auth/server";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { sendSecurityAlertEmail } from "@/lib/auth/mailer";
import { fireAndForgetPush } from "@/lib/push/web-push";
import { revokeOtherUserSessions, SESSION_COOKIE } from "@/lib/auth/session-store";
import { validatePassword } from "@/features/auth/validation";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const auth = await currentAuth();
    if (!auth) throw new ApiError(401, "অনুগ্রহ করে লগইন করুন।");
    const body = await readObjectBody(request);
    if (!body) throw new ApiError(400, "সঠিক তথ্য পাঠান।");

    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
    const passwordError = validatePassword(newPassword);
    if (passwordError || newPassword.length > 256) {
      throw new ApiError(400, passwordError || "নতুন পাসওয়ার্ডটি সঠিক নয়।");
    }

    const row = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: { id: true, password: true, googleSub: true },
    });
    if (!row) throw new ApiError(404, "অ্যাকাউন্ট পাওয়া যায়নি।");

    const jar = await cookies();
    if (!row.password && row.googleSub) {
      // A Google-only session cannot set a password to bypass account confirmation.
      const proof = reviewProof(jar.get(REVIEW_COOKIE)?.value, jar.get(SESSION_COOKIE)?.value);
      if (proof?.action !== "SET_PASSWORD" || proof.sub !== row.googleSub) {
        throw new ApiError(403, "Verify your identity again.");
      }
    }
    if (row.password) {
      const check = await verifyPassword(currentPassword, row.password);
      if (!check.valid) {
        throw new ApiError(401, "বর্তমান পাসওয়ার্ডটি সঠিক নয়।");
      }
    }

    const hashed = await hashPassword(newPassword);
    await prisma.user.update({
      where: { id: row.id, password: row.password, isActive: true, deletedAt: null },
      data: { password: hashed, passwordUpdatedAt: new Date() },
    });

    await revokeOtherUserSessions(row.id, jar.get(SESSION_COOKIE)?.value);

    void sendSecurityAlertEmail({
      to: auth.user.email,
      event: "PASSWORD_CHANGED",
      userAgent: request.headers.get("user-agent") ?? undefined,
    }).catch(() => undefined);
    fireAndForgetPush([row.id], {
      title: "ShareBite BD নিরাপত্তা সতর্কতা",
      body: "আপনার পাসওয়ার্ড পরিবর্তন করা হয়েছে এবং অন্য সব ডিভাইস লগআউট করা হয়েছে।",
      url: auth.user.role === "NGO" ? "/ngo/settings" : auth.user.role === "VOLUNTEER" ? "/volunteer/id-card" : "/donor/settings",
      tag: "sharebite-security",
    });

    const response = NextResponse.json({ changed: true }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.delete(REVIEW_COOKIE);
    return response;
  } catch (error) {
    return apiError(error);
  }
}
