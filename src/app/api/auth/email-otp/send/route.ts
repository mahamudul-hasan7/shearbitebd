import { NextResponse } from "next/server";
import { ApiError, apiError } from "@/lib/api";
import { currentAuth, readObjectBody } from "@/lib/auth/server";
import { issueEmailOtp } from "@/lib/auth/email-otp";
import { validateEmail } from "@/features/auth/validation";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const body = await readObjectBody(request);
    if (!body) throw new ApiError(400, "সঠিক তথ্য পাঠান।");
    const purpose = body.purpose === "VERIFY_EMAIL" ? "VERIFY_EMAIL" : "REGISTER";

    if (purpose === "VERIFY_EMAIL") {
      const auth = await currentAuth();
      if (!auth) throw new ApiError(401, "আগে লগইন করুন।");
      const result = await issueEmailOtp(auth.user.email, "VERIFY_EMAIL");
      return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
    }

    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const emailError = validateEmail(email);
    if (emailError || email.length > 254) {
      throw new ApiError(400, emailError || "সঠিক ইমেইল ঠিকানা দিন।");
    }
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      throw new ApiError(409, "এই ইমেইল দিয়ে ইতিমধ্যে অ্যাকাউন্ট খোলা হয়েছে। লগইন করুন।");
    }

    const result = await issueEmailOtp(email, "REGISTER");
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiError(error);
  }
}
