import { NextResponse } from "next/server";
import { ApiError, apiError } from "@/lib/api";
import { readObjectBody } from "@/lib/auth/server";
import { issueEmailOtp } from "@/lib/auth/email-otp";
import { isEmailDeliveryConfigured } from "@/lib/auth/mailer";
import { validateEmail } from "@/features/auth/validation";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    if (!isEmailDeliveryConfigured()) {
      throw new ApiError(503, "ইমেইল OTP রিসেট সার্ভিস এখনো কনফিগার করা হয়নি।");
    }
    const body = await readObjectBody(request);
    if (!body) throw new ApiError(400, "সঠিক তথ্য পাঠান।");
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const emailError = validateEmail(email);
    if (emailError || email.length > 254) {
      throw new ApiError(400, emailError || "সঠিক ইমেইল ঠিকানা দিন।");
    }

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" }, deletedAt: null, OR: [{ isActive: true }, { deactivatedAt: { not: null } }] },
      select: { email: true },
    });
    if (user) {
      try {
        await issueEmailOtp(user.email, "PASSWORD_RESET");
      } catch (err) {
        if (!(err instanceof ApiError && err.status === 429)) throw err;
      }
    }
    return NextResponse.json({ accepted: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiError(error);
  }
}
