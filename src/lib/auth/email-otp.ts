import { randomBytes, randomInt } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { ApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { isEmailDeliveryConfigured, sendOtpEmail, type EmailOtpPurpose } from "@/lib/auth/mailer";
import { constantTimeEqualText, hmacDigest } from "@/lib/auth/signing";

const OTP_TTL_MS = 10 * 60 * 1000;
const VERIFIED_TOKEN_TTL_MS = 15 * 60 * 1000;
const COOLDOWN_MS = 45 * 1000;
const MAX_ATTEMPTS = 5;

function codeDigest(challengeId: string, email: string, purpose: EmailOtpPurpose, code: string) {
  return hmacDigest("email_otp", `${challengeId}|${email}|${purpose}|${code}`);
}

function tokenDigest(purpose: EmailOtpPurpose, email: string, verificationToken: string) {
  return hmacDigest("email_otp_verified", `${email}|${purpose}|${verificationToken}`);
}

export async function issueEmailOtp(
  rawEmail: string,
  purpose: EmailOtpPurpose,
): Promise<{ sent: boolean; expiresInSeconds: number; cooldownSeconds: number }> {
  if (!isEmailDeliveryConfigured()) {
    throw new ApiError(503, "ইমেইল কোড পাঠানোর সার্ভিস এখনো কনফিগার করা হয়নি।");
  }
  const email = rawEmail.trim().toLowerCase();
  const now = new Date();
  const latest = await prisma.emailOtpChallenge.findFirst({
    where: { email, purpose, consumedAt: null },
    orderBy: { createdAt: "desc" },
    select: { id: true, createdAt: true },
  });
  if (latest) {
    const elapsed = now.getTime() - latest.createdAt.getTime();
    if (elapsed < COOLDOWN_MS) {
      const waitSeconds = Math.ceil((COOLDOWN_MS - elapsed) / 1000);
      throw new ApiError(429, `আবার কোড পাঠাতে অনুগ্রহ করে ${waitSeconds} সেকেন্ড অপেক্ষা করুন।`);
    }
  }

  const code = String(randomInt(100_000, 1_000_000));
  const challengeId = randomBytes(12).toString("hex");
  const challenge = await prisma.emailOtpChallenge.create({
    data: {
      id: challengeId,
      email,
      purpose,
      codeHash: codeDigest(challengeId, email, purpose, code),
      expiresAt: new Date(now.getTime() + OTP_TTL_MS),
      maxAttempts: MAX_ATTEMPTS,
    },
  });

  try {
    await sendOtpEmail({ to: email, code, purpose });
  } catch (error) {
    await prisma.emailOtpChallenge.delete({ where: { id: challenge.id } }).catch(() => undefined);
    throw error;
  }

  return { sent: true, expiresInSeconds: Math.floor(OTP_TTL_MS / 1000), cooldownSeconds: Math.floor(COOLDOWN_MS / 1000) };
}

export async function verifyEmailOtp(
  rawEmail: string,
  purpose: EmailOtpPurpose,
  rawCode: string,
): Promise<{ verificationToken: string; expiresInSeconds: number }> {
  const email = rawEmail.trim().toLowerCase();
  const code = rawCode.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(code)) {
    throw new ApiError(400, "সঠিক ৬ সংখ্যার ইমেইল কোড লিখুন।");
  }

  return prisma.$transaction(async (tx) => {
    const challenge = await tx.emailOtpChallenge.findFirst({
      where: { email, purpose, consumedAt: null },
      orderBy: { createdAt: "desc" },
    });
    if (!challenge) {
      throw new ApiError(404, "কোনো সক্রিয় যাচাই কোড পাওয়া যায়নি। নতুন কোড পাঠান।");
    }
    if (challenge.expiresAt.getTime() <= Date.now()) {
      throw new ApiError(410, "এই কোডের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে নতুন কোড নিন।");
    }
    if (challenge.attempts >= challenge.maxAttempts) {
      throw new ApiError(429, "অনেকবার ভুল কোড দেওয়ায় এই কোডটি লক হয়েছে। নতুন কোড পাঠান।");
    }

    const expectedHash = codeDigest(challenge.id, email, purpose, code);
    if (!constantTimeEqualText(expectedHash, challenge.codeHash)) {
      await tx.emailOtpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new ApiError(401, "ইমেইল কোডটি সঠিক নয়। আবার যাচাই করুন।");
    }

    const verificationToken = randomBytes(24).toString("hex");
    await tx.emailOtpChallenge.update({
      where: { id: challenge.id },
      data: {
        verifiedAt: new Date(),
        expiresAt: new Date(Date.now() + VERIFIED_TOKEN_TTL_MS),
        verificationTokenHash: tokenDigest(purpose, email, verificationToken),
      },
    });
    return { verificationToken, expiresInSeconds: Math.floor(VERIFIED_TOKEN_TTL_MS / 1000) };
  });
}

export async function consumeEmailVerificationToken(
  tx: Prisma.TransactionClient,
  rawEmail: string,
  purpose: EmailOtpPurpose,
  verificationToken: string,
): Promise<boolean> {
  const email = rawEmail.trim().toLowerCase();
  if (!verificationToken || verificationToken.length < 24) return false;
  const digest = tokenDigest(purpose, email, verificationToken);
  const updated = await tx.emailOtpChallenge.updateMany({
    where: {
      email,
      purpose,
      verificationTokenHash: digest,
      verifiedAt: { not: null },
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
    data: { consumedAt: new Date() },
  });
  return updated.count === 1;
}
