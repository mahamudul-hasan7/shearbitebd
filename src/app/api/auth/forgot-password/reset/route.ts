import { NextResponse } from "next/server";
import { ApiError, apiError } from "@/lib/api";
import { readObjectBody } from "@/lib/auth/server";
import { consumeEmailVerificationToken, verifyEmailOtp } from "@/lib/auth/email-otp";
import { hashPassword } from "@/lib/auth/password";
import { sendSecurityAlertEmail } from "@/lib/auth/mailer";
import { fireAndForgetPush } from "@/lib/push/web-push";
import { validateEmail, validatePassword } from "@/features/auth/validation";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const body = await readObjectBody(request);
    if (!body) throw new ApiError(400, "সঠিক তথ্য পাঠান।");
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const code = typeof body.code === "string" ? body.code : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

    const emailError = validateEmail(email);
    if (emailError || email.length > 254) throw new ApiError(400, emailError || "সঠিক ইমেইল দিন।");
    const passwordError = validatePassword(newPassword);
    if (passwordError || newPassword.length > 256) throw new ApiError(400, passwordError || "সঠিক পাসওয়ার্ড দিন।");

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" }, deletedAt: null, OR: [{ isActive: true }, { deactivatedAt: { not: null } }] },
      select: { id: true, email: true, emailVerifiedAt: true },
    });
    if (!user) {
      throw new ApiError(404, "কোনো সক্রিয় যাচাই কোড পাওয়া যায়নি। নতুন কোড পাঠান।");
    }

    const verified = await verifyEmailOtp(user.email, "PASSWORD_RESET", code);
    const hashed = await hashPassword(newPassword);

    await prisma.$transaction(async (tx) => {
      const consumed = await consumeEmailVerificationToken(tx, user.email, "PASSWORD_RESET", verified.verificationToken);
      if (!consumed) throw new ApiError(400, "রিসেট কোডটি ব্যবহার করা যায়নি। আবার চেষ্টা করুন।");
      await tx.user.update({
        where: { id: user.id, email: user.email, deletedAt: null },
        data: {
          password: hashed,
          passwordUpdatedAt: new Date(),
          ...(user.emailVerifiedAt ? {} : { emailVerifiedAt: new Date() }),
        },
      });
      await tx.authSession.deleteMany({ where: { userId: user.id } });
    });

    void sendSecurityAlertEmail({
      to: user.email,
      event: "PASSWORD_RESET",
      userAgent: request.headers.get("user-agent") ?? undefined,
    }).catch(() => undefined);
    fireAndForgetPush([user.id], {
      title: "ShareBite BD নিরাপত্তা সতর্কতা",
      body: "আপনার পাসওয়ার্ড রিসেট সম্পন্ন হয়েছে। নতুন পাসওয়ার্ড দিয়ে লগইন করুন।",
      url: "/login",
      tag: "sharebite-security",
    });

    return NextResponse.json({ reset: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiError(error);
  }
}
