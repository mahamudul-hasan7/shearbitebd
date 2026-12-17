import { createHash, createPublicKey, createVerify, randomBytes, type JsonWebKey as NodeJsonWebKey } from "node:crypto";
import { NextResponse } from "next/server";
import type { AccountAction } from "@/lib/db/account-lifecycle";
import { ApiError } from "@/lib/api";
import { signPayload, verifySignedPayload } from "@/lib/auth/signing";

export const GOOGLE_STATE_COOKIE = "sharebite.google_state";
export const GOOGLE_PENDING_COOKIE = "sharebite.google_pending";
export const GOOGLE_POPUP_MESSAGE_TYPE = "sharebite:google-oauth";
export const GOOGLE_POPUP_CHANNEL = "sharebite-google-oauth";
const DEFAULT_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const DEFAULT_TOKEN_URL = "https://oauth2.googleapis.com/token";
const DEFAULT_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";

export type GoogleReviewAction = AccountAction | "SET_PASSWORD";

export interface GoogleReview {
  action: GoogleReviewAction;
  sessionHash: string;
  returnPath: string;
}

export interface GoogleOAuthState {
  review?: GoogleReview;
  state: string;
  codeVerifier: string;
  nonce: string;
  mode: "login" | "register" | "reauth";
  role?: "donor" | "ngo" | "volunteer";
  next?: string;
  popup?: boolean;
  redirectUri: string;
  exp: number;
}

export interface PendingGoogleProfile {
  sub: string;
  email: string;
  name: string;
  picture?: string;
  emailVerified: boolean;
  role?: "donor" | "ngo" | "volunteer";
  exp: number;
}

type JsonWebKeyWithKid = NodeJsonWebKey & {
  kid?: string;
};

let jwksCache: { url: string; keys: JsonWebKeyWithKid[]; expiresAt: number } | null = null;

export function getGoogleOAuthConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "";
  return {
    enabled: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    authUrl: process.env.GOOGLE_AUTH_URL?.trim() || DEFAULT_AUTH_URL,
    tokenUrl: process.env.GOOGLE_TOKEN_URL?.trim() || DEFAULT_TOKEN_URL,
    jwksUrl: process.env.GOOGLE_JWKS_URL?.trim() || DEFAULT_JWKS_URL,
  };
}

export function isGoogleOAuthConfigured(): boolean {
  return getGoogleOAuthConfig().enabled;
}

export function requestOrigin(request: Request): string {
  const reqUrl = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || reqUrl.host;
  const proto = request.headers.get("x-forwarded-proto") || reqUrl.protocol.replace(":", "") || "http";
  return `${proto}://${host}`;
}

export function resolveGoogleRedirectUri(request: Request): string {
  const explicit = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (explicit) return explicit;
  const origin = requestOrigin(request);
  const parsed = new URL(origin);
  if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1" || parsed.protocol === "https:") {
    return `${origin}/api/auth/google/callback`;
  }
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || origin).replace(/\/+$/, "");
  return `${appUrl}/api/auth/google/callback`;
}

export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier, "ascii").digest("base64url");
  return { verifier, challenge };
}

export function createGoogleAuthorizationRedirect(
  request: Request,
  options: { review?: GoogleReview; mode: "login" | "register" | "reauth"; role?: "donor" | "ngo" | "volunteer"; next?: string; popup?: boolean },
): { url: string; stateCookie: string } {
  const cfg = getGoogleOAuthConfig();
  if (!cfg.enabled) {
    throw new ApiError(503, "Google Sign-In এখনো কনফিগার করা হয়নি।");
  }
  const state = randomBytes(24).toString("base64url");
  const nonce = randomBytes(24).toString("base64url");
  const { verifier, challenge } = createPkcePair();
  const redirectUri = resolveGoogleRedirectUri(request);
  const stateCookie = signPayload<GoogleOAuthState>("google_oauth_state", {
    state,
    codeVerifier: verifier,
    nonce,
    mode: options.mode,
    review: options.review,
    role: options.role,
    next: options.next,
    popup: Boolean(options.popup),
    redirectUri,
    exp: Date.now() + 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
    ...(options.review ? { max_age: "0" } : {}),
  });
  return { url: `${cfg.authUrl}?${params}`, stateCookie };
}

async function fetchJwksKeys(jwksUrl: string): Promise<JsonWebKeyWithKid[]> {
  if (jwksCache && jwksCache.url === jwksUrl && jwksCache.expiresAt > Date.now()) {
    return jwksCache.keys;
  }
  const res = await fetch(jwksUrl, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new ApiError(502, "Google verification keys could not be loaded.");
  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlMs = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]), 3600) * 1000 : 300_000;
  const data = (await res.json()) as { keys?: JsonWebKeyWithKid[] };
  const keys = Array.isArray(data.keys) ? data.keys : [];
  jwksCache = { url: jwksUrl, keys, expiresAt: Date.now() + ttlMs };
  return keys;
}

export async function verifyGoogleIdToken(
  idToken: string,
  options: { expectedAudience: string; expectedNonce?: string; jwksUrl?: string },
): Promise<PendingGoogleProfile> {
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new ApiError(401, "Invalid Google identity token.");
  const [headerB64, payloadB64, sigB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: {
    iss?: string;
    aud?: string | string[];
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
    nonce?: string;
    exp?: number;
  };
  try {
    header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8"));
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    throw new ApiError(401, "Malformed Google identity token.");
  }

  if (header.alg !== "RS256" || !header.kid) {
    throw new ApiError(401, "Unsupported Google token signing algorithm.");
  }
  const jwksUrl = options.jwksUrl || getGoogleOAuthConfig().jwksUrl;
  let keys = await fetchJwksKeys(jwksUrl);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    jwksCache = null;
    keys = await fetchJwksKeys(jwksUrl);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) throw new ApiError(401, "Google signing key was not recognized.");

  const publicKey = createPublicKey({ key: jwk as NodeJsonWebKey, format: "jwk" });
  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  if (!verifier.verify(publicKey, Buffer.from(sigB64, "base64url"))) {
    throw new ApiError(401, "Google token signature verification failed.");
  }

  const validIssuer = payload.iss === "https://accounts.google.com" || payload.iss === "accounts.google.com";
  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  const validAudience = audiences.includes(options.expectedAudience);
  const notExpired = typeof payload.exp === "number" && payload.exp * 1000 > Date.now() - 30_000;
  if (!validIssuer || !validAudience || !notExpired) {
    throw new ApiError(401, "Google identity token expired or audience mismatch.");
  }
  if (options.expectedNonce && payload.nonce !== options.expectedNonce) {
    throw new ApiError(401, "Google nonce check failed.");
  }
  if (!payload.sub || !payload.email || payload.email_verified !== true) {
    throw new ApiError(403, "Google account email must be verified before signing in.");
  }

  return {
    sub: payload.sub,
    email: payload.email.trim().toLowerCase(),
    name: (payload.name || payload.email.split("@")[0] || "Google User").trim(),
    picture: typeof payload.picture === "string" ? payload.picture : undefined,
    emailVerified: true,
    exp: Date.now() + 15 * 60 * 1000,
  };
}

export async function exchangeGoogleAuthCode(
  code: string,
  stateRecord: GoogleOAuthState,
): Promise<PendingGoogleProfile> {
  const cfg = getGoogleOAuthConfig();
  if (!cfg.enabled) throw new ApiError(503, "Google Sign-In এখনো কনফিগার করা হয়নি।");

  const body = new URLSearchParams({
    code,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    redirect_uri: stateRecord.redirectUri,
    grant_type: "authorization_code",
    code_verifier: stateRecord.codeVerifier,
  });
  const res = await fetch(cfg.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new ApiError(401, "Google authorization code exchange failed.");
  const tokenData = (await res.json()) as { id_token?: string };
  if (!tokenData.id_token) throw new ApiError(401, "Google response did not return an identity token.");
  return verifyGoogleIdToken(tokenData.id_token, {
    expectedAudience: cfg.clientId,
    expectedNonce: stateRecord.nonce,
    jwksUrl: cfg.jwksUrl,
  });
}

export function encodeGooglePendingCookie(profile: PendingGoogleProfile): string {
  return signPayload("google_pending", profile);
}

export function decodeGooglePendingCookie(token: string | undefined): PendingGoogleProfile | undefined {
  const profile = verifySignedPayload<PendingGoogleProfile>("google_pending", token);
  if (!profile || !profile.sub || !profile.email || profile.emailVerified !== true) return undefined;
  return profile;
}

export function setCookieSecureFlag(): boolean {
  return process.env.AUTH_COOKIE_SECURE === "true";
}

export function clearGoogleTransientCookie(response: NextResponse, name: string) {
  response.cookies.set(name, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: setCookieSecureFlag(),
    maxAge: 0,
  });
}

function escapeHtmlAttr(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function safeInlineJson(value: unknown): string {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026");
}

export function createGooglePopupCompletionResponse(redirectPath: string, origin: string): NextResponse {
  const safePath =
    redirectPath.startsWith("/") && !redirectPath.startsWith("//") && !redirectPath.startsWith("/\\")
      ? redirectPath
      : "/login";
  const payload = {
    type: GOOGLE_POPUP_MESSAGE_TYPE,
    redirectTo: safePath,
    ts: Date.now(),
  };
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>ShareBite BD</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; min-height: 100vh; display: grid; place-items: center; background: #ecfdf5; color: #0f172a; padding: 24px; }
    .card { max-width: 360px; width: 100%; background: #ffffff; border: 1px solid #d1fae5; border-radius: 20px; padding: 24px; text-align: center; box-shadow: 0 12px 30px rgba(6, 95, 70, 0.08); }
    .btn { display: inline-block; margin-top: 14px; padding: 10px 18px; border-radius: 12px; background: #047857; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; }
    p { margin: 8px 0 0; font-size: 14px; color: #475569; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <strong style="font-size:17px;">ShareBite BD</strong>
    <p>Google verification complete. Returning to ShareBite BD...</p>
    <a class="btn" href="${escapeHtmlAttr(safePath)}">Continue</a>
  </div>
  <script>
    (function () {
      var data = ${safeInlineJson(payload)};
      var expectedOrigin = ${safeInlineJson(origin)};
      var delivered = false;
      try {
        if (window.opener && window.opener !== window) {
          window.opener.postMessage(data, expectedOrigin);
          delivered = true;
        }
      } catch (e) {}
      try {
        if ("BroadcastChannel" in window) {
          var ch = new BroadcastChannel(${safeInlineJson(GOOGLE_POPUP_CHANNEL)});
          ch.postMessage(data);
          ch.close();
        }
      } catch (e) {}
      try {
        localStorage.setItem("sharebite_google_oauth_result", JSON.stringify(data));
      } catch (e) {}
      try { window.close(); } catch (e) {}
      setTimeout(function () {
        if (!window.closed && !delivered) {
          window.location.replace(data.redirectTo);
        }
      }, 650);
    })();
  </script>
</body>
</html>`;

  const response = new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
  return response;
}
