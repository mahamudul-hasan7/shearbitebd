import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ApiError, apiError } from "@/lib/api";
import { currentAuth, readObjectBody } from "@/lib/auth/server";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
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
      select: { id: true, password: true },
    });
    if (!row) throw new ApiError(404, "অ্যাকাউন্ট পাওয়া যায়নি।");

    if (row.password) {
      const check = await verifyPassword(currentPassword, row.password);
      if (!check.valid) {
        throw new ApiError(401, "বর্তমান পাসওয়ার্ডটি সঠিক নয়।");
      }
    }

    const hashed = await hashPassword(newPassword);
    await prisma.user.update({
      where: { id: row.id },
      data: { password: hashed, passwordUpdatedAt: new Date() },
    });

    const jar = await cookies();
    await revokeOtherUserSessions(row.id, jar.get(SESSION_COOKIE)?.value);

    return NextResponse.json({ changed: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiError(error);
  }
}
