import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { decodeGooglePendingCookie, GOOGLE_PENDING_COOKIE, isGoogleOAuthConfigured } from "@/lib/auth/google-oauth";
import { getEmailDeliveryProvider, isEmailDeliveryConfigured } from "@/lib/auth/mailer";

export async function GET() {
  const jar = await cookies();
  const pending = decodeGooglePendingCookie(jar.get(GOOGLE_PENDING_COOKIE)?.value);
  return NextResponse.json(
    {
      googleEnabled: isGoogleOAuthConfigured(),
      emailOtpEnabled: isEmailDeliveryConfigured(),
      emailProvider: getEmailDeliveryProvider(),
      pendingGoogle: pending
        ? {
            email: pending.email,
            name: pending.name,
            picture: pending.picture ?? null,
            role: pending.role ?? null,
          }
        : null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
