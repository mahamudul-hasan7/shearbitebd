import { finishReview } from "@/lib/auth/google-review";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ApiError } from "@/lib/api";
import { applySessionCookie } from "@/lib/auth/server";
import { createSession, SESSION_COOKIE } from "@/lib/auth/session-store";
import { resolveOrLinkGoogleAccount } from "@/lib/db/accounts";
import {
  clearGoogleTransientCookie,
  createGooglePopupCompletionResponse,
  encodeGooglePendingCookie,
  exchangeGoogleAuthCode,
  GOOGLE_PENDING_COOKIE,
  GOOGLE_STATE_COOKIE,
  requestOrigin,
  setCookieSecureFlag,
  type GoogleOAuthState,
} from "@/lib/auth/google-oauth";
import { verifySignedPayload } from "@/lib/auth/signing";
import { UserRole } from "@/lib/constants/roles";

function roleLandingPath(role: UserRole): string {
  if (role === UserRole.ADMIN) return "/admin/dashboard";
  if (role === UserRole.NGO) return "/ngo/dashboard";
  if (role === UserRole.VOLUNTEER) return "/volunteer/dashboard";
  return "/donor/dashboard";
}

function safeDestination(requestedPath: string | undefined, role: UserRole): string {
  const landing = roleLandingPath(role);
  const roleBase = landing.slice(0, landing.lastIndexOf("/") + 1);
  if (requestedPath?.startsWith(roleBase) && !requestedPath.startsWith("//")) return requestedPath;
  return landing;
}

function createOAuthResultResponse(request: Request, targetPath: string, popup?: boolean): NextResponse {
  const origin = requestOrigin(request);
  if (popup) {
    return createGooglePopupCompletionResponse(targetPath, origin);
  }
  const response = NextResponse.redirect(new URL(targetPath, origin));
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function redirectWithAuthError(request: Request, code: string, popup?: boolean) {
  const target = new URL("/login", requestOrigin(request));
  target.searchParams.set("authError", code);
  const res = createOAuthResultResponse(request, `${target.pathname}${target.search}`, popup);
  clearGoogleTransientCookie(res, GOOGLE_STATE_COOKIE);
  return res;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const errorParam = url.searchParams.get("error");
  const code = url.searchParams.get("code");
  const stateParam = url.searchParams.get("state");
  const jar = await cookies();
  const stateRecord = verifySignedPayload<GoogleOAuthState>(
    "google_oauth_state",
    jar.get(GOOGLE_STATE_COOKIE)?.value,
  );
  const isPopup = Boolean(stateRecord?.popup);

  if (stateRecord?.mode === "reauth" && stateRecord.review) {
    const { review } = stateRecord;
    if (errorParam || !code || !stateParam || stateRecord.state !== stateParam) return finishReview(request, review);
    try {
      const profile = await exchangeGoogleAuthCode(code, stateRecord);
      return finishReview(request, review, profile.sub);
    } catch {
      return finishReview(request, review);
    }
  }

  if (errorParam) {
    return redirectWithAuthError(
      request,
      errorParam === "access_denied" ? "google_cancelled" : "google_failed",
      isPopup,
    );
  }

  if (!code || !stateParam || !stateRecord || stateRecord.state !== stateParam) {
    return redirectWithAuthError(request, "google_state_invalid", isPopup);
  }

  try {
    const profile = await exchangeGoogleAuthCode(code, stateRecord);
    const lookup = await resolveOrLinkGoogleAccount({
      sub: profile.sub,
      email: profile.email,
      picture: profile.picture,
    });

    if (lookup.status === "blocked") {
      return redirectWithAuthError(request, "account_blocked", isPopup);
    }
    if (lookup.status === "unverified_conflict") {
      return redirectWithAuthError(request, "unverified_conflict", isPopup);
    }

    if (lookup.status === "authenticated") {
      const created = await createSession(
        lookup.user.id,
        true,
        jar.get(SESSION_COOKIE)?.value,
        request.headers.get("user-agent") ?? undefined,
        lookup.user.reactivationVersion,
      );
      if (!created) return redirectWithAuthError(request, "account_blocked", isPopup);
      const target = safeDestination(stateRecord.next, lookup.user.role);
      const response = createOAuthResultResponse(request, target, isPopup);
      applySessionCookie(response, created.token, true, created.maxAge);
      clearGoogleTransientCookie(response, GOOGLE_STATE_COOKIE);
      clearGoogleTransientCookie(response, GOOGLE_PENDING_COOKIE);
      return response;
    }

    // New Google user -> transfer verified Gmail profile to registration step.
    const registerParams = new URLSearchParams({ google: "1" });
    if (stateRecord.role) registerParams.set("role", stateRecord.role);
    const response = createOAuthResultResponse(request, `/register?${registerParams}`, isPopup);
    clearGoogleTransientCookie(response, GOOGLE_STATE_COOKIE);
    response.cookies.set(
      GOOGLE_PENDING_COOKIE,
      encodeGooglePendingCookie({ ...profile, role: stateRecord.role }),
      {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: setCookieSecureFlag(),
        maxAge: 900,
      },
    );
    return response;
  } catch (error) {
    if (error instanceof ApiError && error.status === 503) {
      return redirectWithAuthError(request, "google_not_configured", isPopup);
    }
    return redirectWithAuthError(request, "google_failed", isPopup);
  }
}
