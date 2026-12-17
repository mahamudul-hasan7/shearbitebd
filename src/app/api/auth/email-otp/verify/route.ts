import { NextResponse } from "next/server";
import { ApiError, apiError } from "@/lib/api";
import { currentAuth, readObjectBody } from "@/lib/auth/server";
import { consumeEmailVerificationToken, verifyEmailOtp } from "@/lib/auth/email-otp";
import { validateEmail } from "@/features/auth/validation";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const body = await readObjectBody(request);
    if (!body) throw new ApiError(400, "সঠিক তথ্য পাঠান।");
    const purpose = body.purpose === "VERIFY_EMAIL" ? "VERIFY_EMAIL" : "REGISTER";
    const code = typeof body.code === "string" ? body.code : "";

    if (purpose === "VERIFY_EMAIL") {
      const auth = await currentAuth();
      if (!auth) throw new ApiError(401, "আগে লগইন করুন।");
      const verified = await verifyEmailOtp(auth.user.email, "VERIFY_EMAIL", code);
      await prisma.$transaction(async (tx) => {
        const consumed = await consumeEmailVerificationToken(tx, auth.user.email, "VERIFY_EMAIL", verified.verificationToken);
        if (!consumed) throw new ApiError(400, "কোডটি যাচাই করা যায়নি। আবার চেষ্টা করুন।");
        await tx.user.update({ where: { id: auth.user.id }, data: { emailVerifiedAt: new Date() } });
      });
      return NextResponse.json({ verified: true }, { headers: { "Cache-Control": "no-store" } });
    }

    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const emailError = validateEmail(email);
    if (emailError || email.length > 254) {
      throw new ApiError(400, emailError || "সঠিক ইমেইল ঠিকানা দিন।");
    }

    const result = await verifyEmailOtp(email, "REGISTER", code);
    return NextResponse.json(
      { verified: true, verificationToken: result.verificationToken, expiresInSeconds: result.expiresInSeconds },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiError(error);
  }
}
