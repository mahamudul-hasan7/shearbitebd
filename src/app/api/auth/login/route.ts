import { NextResponse } from "next/server";
import { disabledDemoIdentity } from "@/lib/auth/demo-mode";
import { findAccount } from "@/lib/db/accounts";
import { authenticatedResponse, readObjectBody } from "@/lib/auth/server";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const body = await readObjectBody(request);
  if (!body || typeof body.email !== "string" || typeof body.password !== "string" || !body.email.trim() || !body.password || body.password.length > 256 || body.email.length > 254 || (body.remember !== undefined && typeof body.remember !== "boolean")) {
    return NextResponse.json({ error: "সঠিক ইমেইল, মোবাইল বা ইউজারনেম এবং পাসওয়ার্ড দিন।" }, { status: 400 });
  }
  try {
    const user = await findAccount(body.email);
    if (user && !user.password && user.googleConnected) {
      return NextResponse.json(
        { error: "এই অ্যাকাউন্টটি Google দিয়ে খোলা হয়েছে। 'Continue with Google' বাটনে ক্লিক করে লগইন করুন।" },
        { status: 401 },
      );
    }
    const { valid, needsUpgrade } = await verifyPassword(body.password, user?.password);
    if (!user || !valid || disabledDemoIdentity(user.email)) {
      return NextResponse.json({ error: "ইমেইল/মোবাইল/ইউজারনেম অথবা পাসওয়ার্ড সঠিক নয়।" }, { status: 401 });
    }
    if (needsUpgrade && user.password) {
      const upgraded = await hashPassword(body.password);
      await prisma.user.updateMany({
        where: { id: user.id, password: user.password },
        data: { password: upgraded, passwordUpdatedAt: new Date() },
      });
    }
    return await authenticatedResponse(user, body.remember === true, 200, request);
  } catch {
    return NextResponse.json({ error: "লগইন করা যায়নি। কিছুক্ষণ পরে চেষ্টা করুন।" }, { status: 500 });
  }
}
