import { NextResponse } from "next/server";
import { clearGoogleTransientCookie, GOOGLE_PENDING_COOKIE } from "@/lib/auth/google-oauth";

export async function DELETE() {
  const response = NextResponse.json({ cleared: true }, { headers: { "Cache-Control": "no-store" } });
  clearGoogleTransientCookie(response, GOOGLE_PENDING_COOKIE);
  return response;
}
