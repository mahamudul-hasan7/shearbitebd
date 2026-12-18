import { NextResponse } from "next/server";
import {
  createGoogleAuthorizationRedirect,
  GOOGLE_STATE_COOKIE,
  isGoogleOAuthConfigured,
  requestOrigin,
  setCookieSecureFlag,
} from "@/lib/auth/google-oauth";

function safeRole(value: string | null): "donor" | "ngo" | "volunteer" | undefined {
  const clean = value?.toLowerCase();
  if (clean === "donor" || clean === "ngo" || clean === "volunteer") return clean;
  return undefined;
}

function safeNext(value: string | null): string | undefined {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return undefined;
  return value;
}

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const mode = reqUrl.searchParams.get("mode") === "register" ? "register" : "login";
  const role = safeRole(reqUrl.searchParams.get("role"));
  const next = safeNext(reqUrl.searchParams.get("next"));
  const popup = reqUrl.searchParams.get("popup") === "1";

  if (!isGoogleOAuthConfigured()) {
    const fallback = new URL(mode === "register" ? "/register" : "/login", requestOrigin(request));
    fallback.searchParams.set("authError", "google_not_configured");
    if (role && mode === "register") fallback.searchParams.set("role", role);
    return NextResponse.redirect(fallback);
  }

  const { url, stateCookie } = createGoogleAuthorizationRedirect(request, { mode, role, next, popup });
  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "no-store");
  response.cookies.set(GOOGLE_STATE_COOKIE, stateCookie, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: setCookieSecureFlag(),
    maxAge: 600,
  });
  return response;
}
