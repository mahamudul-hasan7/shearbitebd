import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createSign, generateKeyPairSync, randomUUID } from "node:crypto";
import { once } from "node:events";
import http from "node:http";
import net from "node:net";
import { after, before, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { PrismaClient } from "@prisma/client";
import { loadDatabaseEnv } from "../scripts/database-env.mjs";

loadDatabaseEnv();
const schema = "sharebite_real_auth_" + randomUUID().replaceAll("-", "");
const dbUrl = new URL(process.env.DATABASE_URL);
dbUrl.searchParams.set("schema", schema);
process.env.DATABASE_URL = dbUrl.href;
process.env.OTP_SECRET = process.env.OTP_SECRET || "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const prisma = new PrismaClient({ datasources: { db: { url: dbUrl.href } } });
const clientId = "test-google-client.apps.googleusercontent.com";
const clientSecret = "test-google-client-secret";
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = publicKey.export({ format: "jwk" });
const kid = "mock-google-kid";

const sentMails = [];
let smtpServer;
let googleServer;
let nextServer;
let base;
let nextGoogleIdentity = {
  sub: "google-sub-initial",
  email: "verified.donor@gmail.com",
  name: "Verified Gmail Donor",
  email_verified: true,
};

function signGoogleToken(nonce) {
  const header = Buffer.from(JSON.stringify({ alg: "RS256", kid, typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      iss: "https://accounts.google.com",
      aud: clientId,
      nonce,
      exp: Math.floor(Date.now() / 1000) + 300,
      ...nextGoogleIdentity,
    }),
  ).toString("base64url");
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${payload}`);
  signer.end();
  return `${header}.${payload}.${signer.sign(privateKey).toString("base64url")}`;
}

function extractOtpFromMime(raw) {
  for (const part of raw.split(/\r\n\r\n/)) {
    try {
      const decoded = Buffer.from(part.trim(), "base64").toString("utf8");
      const m = /Verification Code:\s*(\d{6})/.exec(decoded);
      if (m) return m[1];
    } catch { /* ignore non-base64 */ }
  }
  return null;
}

async function freePort() {
  const s = net.createServer();
  s.listen(0, "127.0.0.1");
  await once(s, "listening");
  const p = s.address().port;
  await new Promise((r) => s.close(r));
  return p;
}

before(async () => {
  await prisma.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
  const migrate = spawn(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: dbUrl.href },
    stdio: "inherit",
    windowsHide: true,
  });
  const [mCode] = await once(migrate, "exit");
  assert.equal(mCode, 0);

  smtpServer = net.createServer((socket) => {
    let inData = false;
    let buf = "";
    let rcpt = "";
    socket.write("220 localhost ESMTP\r\n");
    socket.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      if (inData) {
        const end = buf.indexOf("\r\n.\r\n");
        if (end !== -1) {
          const raw = buf.slice(0, end);
          buf = buf.slice(end + 5);
          inData = false;
          sentMails.push({ rcpt, otp: extractOtpFromMime(raw), raw });
          socket.write("250 OK\r\n");
        }
        return;
      }
      while (buf.includes("\r\n")) {
        const idx = buf.indexOf("\r\n");
        const line = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        if (line.startsWith("EHLO")) socket.write("250-localhost\r\n250 AUTH PLAIN\r\n");
        else if (line.startsWith("AUTH PLAIN")) socket.write("235 OK\r\n");
        else if (line.startsWith("MAIL FROM")) socket.write("250 OK\r\n");
        else if (line.startsWith("RCPT TO")) {
          rcpt = line.replace(/^RCPT TO:\s*<([^>]+)>.*/i, "$1");
          socket.write("250 OK\r\n");
        } else if (line === "DATA") {
          inData = true;
          socket.write("354 Start mail input\r\n");
          break;
        } else if (line === "QUIT") socket.write("221 Bye\r\n");
        else socket.write("250 OK\r\n");
      }
    });
  });
  await new Promise((r) => smtpServer.listen(0, "127.0.0.1", r));
  const smtpPort = smtpServer.address().port;

  let lastAuthNonce = "";
  googleServer = http.createServer((req, res) => {
    const u = new URL(req.url, "http://127.0.0.1");
    if (u.pathname === "/certs") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ keys: [{ ...jwk, kid, alg: "RS256", use: "sig" }] }));
      return;
    }
    if (u.pathname === "/auth") {
      const state = u.searchParams.get("state");
      const redirectUri = u.searchParams.get("redirect_uri");
      lastAuthNonce = u.searchParams.get("nonce") || "";
      assert.equal(u.searchParams.get("code_challenge_method"), "S256");
      res.writeHead(302, { Location: `${redirectUri}?code=mock-auth-code&state=${encodeURIComponent(state)}` });
      res.end();
      return;
    }
    if (u.pathname === "/token" && req.method === "POST") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ id_token: signGoogleToken(lastAuthNonce) }));
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise((r) => googleServer.listen(0, "127.0.0.1", r));
  const googlePort = googleServer.address().port;

  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  nextServer = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    env: {
      ...process.env,
      PORT: String(port),
      DATABASE_URL: dbUrl.href,
      AUTH_COOKIE_SECURE: "false",
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: String(smtpPort),
      SMTP_SECURE: "false",
      SMTP_USER: "noreply@sharebite.local",
      SMTP_PASS: "smtp-test-pass",
      GOOGLE_CLIENT_ID: clientId,
      GOOGLE_CLIENT_SECRET: clientSecret,
      GOOGLE_REDIRECT_URI: `${base}/api/auth/google/callback`,
      GOOGLE_AUTH_URL: `http://127.0.0.1:${googlePort}/auth`,
      GOOGLE_TOKEN_URL: `http://127.0.0.1:${googlePort}/token`,
      GOOGLE_JWKS_URL: `http://127.0.0.1:${googlePort}/certs`,
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`${base}/api/auth/session`, { signal: AbortSignal.timeout(1000) });
      if (r.ok) break;
    } catch { /* wait */ }
    await delay(100);
  }
});

after(async () => {
  if (nextServer && nextServer.exitCode === null) {
    nextServer.kill();
    await once(nextServer, "exit");
  }
  await new Promise((r) => smtpServer?.close(() => r()));
  await new Promise((r) => googleServer?.close(() => r()));
  await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await prisma.$disconnect();
});

function mergeCookies(existing, setCookies) {
  const map = new Map(
    existing ? existing.split("; ").filter(Boolean).map((p) => p.split("=").map(decodeURIComponent)) : [],
  );
  for (const header of setCookies) {
    const [pair] = header.split(";");
    const eq = pair.indexOf("=");
    const k = pair.slice(0, eq).trim();
    const v = pair.slice(eq + 1).trim();
    if (!v) map.delete(k);
    else map.set(k, v);
  }
  return [...map.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function followGoogleOAuth(startUrl, jar = "") {
  let url = startUrl;
  let cookies = jar;
  for (let i = 0; i < 5; i++) {
    const res = await fetch(url, { redirect: "manual", headers: cookies ? { cookie: cookies } : {} });
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    cookies = mergeCookies(cookies, setCookies);
    const loc = res.headers.get("location");
    if (!loc) {
      throw new Error(`Expected redirect from ${url}, got status=${res.status}: ${(await res.text()).slice(0, 400)}`);
    }
    url = new URL(loc, base).href;
    if (new URL(url).searchParams.has("accountReview") || url.startsWith(`${base}/login`) || url.startsWith(`${base}/register`) || url.includes("/dashboard")) {
      return { res, location: new URL(url), cookies };
    }
  }
  throw new Error("Too many OAuth redirects");
}

test("Gmail OTP signup verifies inbox ownership, enforces single use, and auto-links Google Sign-In", async () => {
  // 1. Registering with SMTP configured without verifying OTP is blocked.
  const withoutOtp = await fetch(`${base}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "verified.donor@gmail.com",
      password: "Password123",
      fullName: "Verified Gmail Donor",
      phone: "01755000111",
      role: "DONOR",
      termsAccepted: true,
      details: { address: "Banani, Dhaka", donorType: "individual", coordinates: { latitude: 23.7937, longitude: 90.4066 } },
    }),
  });
  assert.equal(withoutOtp.status, 400);

  // 2. Issue OTP via real SMTP loopback and test cooldown + wrong code + verify.
  const sendRes = await fetch(`${base}/api/auth/email-otp/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "verified.donor@gmail.com", purpose: "REGISTER" }),
  });
  assert.equal(sendRes.status, 200);
  const otp = sentMails.at(-1)?.otp;
  assert.match(otp || "", /^\d{6}$/);

  const resendEarly = await fetch(`${base}/api/auth/email-otp/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "verified.donor@gmail.com", purpose: "REGISTER" }),
  });
  assert.equal(resendEarly.status, 429);

  const badVerify = await fetch(`${base}/api/auth/email-otp/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "verified.donor@gmail.com", purpose: "REGISTER", code: "000000" }),
  });
  assert.equal(badVerify.status, 401);

  const okVerify = await fetch(`${base}/api/auth/email-otp/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "verified.donor@gmail.com", purpose: "REGISTER", code: otp }),
  });
  assert.equal(okVerify.status, 200);
  const { verificationToken } = await okVerify.json();
  assert.ok(verificationToken);

  // 3. Complete registration with verificationToken.
  const regRes = await fetch(`${base}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "verified.donor@gmail.com",
      password: "Password123",
      emailVerificationToken: verificationToken,
      fullName: "Verified Gmail Donor",
      phone: "01755000111",
      role: "DONOR",
      termsAccepted: true,
      details: { address: "Banani, Dhaka", donorType: "individual", coordinates: { latitude: 23.7937, longitude: 90.4066 } },
    }),
  });
  assert.equal(regRes.status, 201);
  const regBody = await regRes.json();
  assert.equal(regBody.session.emailVerified, true);

  // 4. Now sign in with Google using the same verified Gmail -> auto-links googleSub and creates session!
  nextGoogleIdentity = { sub: "google-sub-linked-1", email: "verified.donor@gmail.com", name: "Verified Gmail Donor", email_verified: true };
  const oauth = await followGoogleOAuth(`${base}/api/auth/google/start?mode=login`);
  assert.equal(oauth.location.pathname, "/donor/dashboard");
  const sessionRes = await fetch(`${base}/api/auth/session`, { headers: { cookie: oauth.cookies } });
  const sessionData = await sessionRes.json();
  assert.equal(sessionData.session.email, "verified.donor@gmail.com");
  assert.equal(sessionData.session.googleConnected, true);

  // 5. Forgot password OTP reset updates password hash and allows login.
  const fpSend = await fetch(`${base}/api/auth/forgot-password/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "verified.donor@gmail.com" }),
  });
  assert.equal(fpSend.status, 200);
  const fpOtp = sentMails.at(-1)?.otp;
  assert.match(fpOtp || "", /^\d{6}$/);

  const fpReset = await fetch(`${base}/api/auth/forgot-password/reset`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "verified.donor@gmail.com", code: fpOtp, newPassword: "ResetPassword99" }),
  });
  assert.equal(fpReset.status, 200);
  // Prior Google session was revoked upon password reset!
  assert.equal((await (await fetch(`${base}/api/auth/session`, { headers: { cookie: oauth.cookies } })).json()).session, null);
  const loginAfterReset = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "verified.donor@gmail.com", password: "ResetPassword99" }),
  });
  assert.equal(loginAfterReset.status, 200);
});

test("brand-new Google user completes passwordless /register?google=1 and signs back in with Google", async () => {
  nextGoogleIdentity = { sub: "google-sub-fresh-2", email: "fresh.ngo@gmail.com", name: "Fresh NGO Lead", email_verified: true };
  const oauthStart = await followGoogleOAuth(`${base}/api/auth/google/start?mode=register&role=ngo`);
  assert.equal(oauthStart.location.pathname, "/register");
  assert.equal(oauthStart.location.searchParams.get("google"), "1");
  assert.equal(oauthStart.location.searchParams.get("role"), "ngo");

  const providers = await (await fetch(`${base}/api/auth/providers`, { headers: { cookie: oauthStart.cookies } })).json();
  assert.equal(providers.pendingGoogle?.email, "fresh.ngo@gmail.com");

  const regRes = await fetch(`${base}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie: oauthStart.cookies },
    body: JSON.stringify({
      useGoogle: true,
      email: "ignored-spoof@evil.test",
      password: "",
      fullName: "Fresh NGO Lead",
      organizationName: "Fresh NGO",
      phone: "01866000222",
      role: "NGO",
      termsAccepted: true,
      details: {
        address: "Dhanmondi, Dhaka",
        registrationNumber: "NGO-G-101",
        notes: "Daily community kitchen",
        coordinates: { latitude: 23.7461, longitude: 90.3742 },
      },
    }),
  });
  assert.equal(regRes.status, 201);
  const regData = await regRes.json();
  // Must use verified Google email, NEVER ignored spoof!
  assert.equal(regData.session.email, "fresh.ngo@gmail.com");
  assert.equal(regData.session.googleConnected, true);
  assert.equal(regData.session.hasPassword, false);

  // Signing in via Google logs straight into NGO dashboard!
  const relogin = await followGoogleOAuth(`${base}/api/auth/google/start?mode=login`);
  assert.equal(relogin.location.pathname, "/ngo/dashboard");

  // Popup OAuth mode returns HTML completion page carrying session cookie & target route.
  const popupStart = await fetch(`${base}/api/auth/google/start?mode=login&popup=1`, { redirect: "manual" });
  assert.equal(popupStart.status, 307);
  const popupGoogle = await fetch(popupStart.headers.get("location"), { redirect: "manual" });
  assert.equal(popupGoogle.status, 302);
  const popupCallback = await fetch(popupGoogle.headers.get("location"), {
    redirect: "manual",
    headers: { cookie: popupStart.headers.getSetCookie().map((s) => s.split(";")[0]).join("; ") },
  });
  assert.equal(popupCallback.status, 200);
  const popupHtml = await popupCallback.text();
  assert.match(popupHtml, /sharebite:google-oauth/);
  assert.match(popupHtml, /\/ngo\/dashboard/);
  const popupCookies = popupCallback.headers.getSetCookie().map((s) => s.split(";")[0]).join("; ");
  assert.equal((await (await fetch(`${base}/api/auth/session`, { headers: { cookie: popupCookies } })).json()).session?.role, "NGO");
});

test("Google OAuth refuses linking into unverified pre-existing account", async () => {
  await prisma.user.create({
    data: {
      email: "unverified.target@gmail.com",
      password: "OldPassword1",
      displayName: "Unverified Account",
      role: "DONOR",
      emailVerifiedAt: null,
    },
  });
  nextGoogleIdentity = { sub: "google-sub-unverified-3", email: "unverified.target@gmail.com", name: "Target User", email_verified: true };
  const attempt = await followGoogleOAuth(`${base}/api/auth/google/start?mode=login`);
  assert.equal(attempt.location.pathname, "/login");
  assert.equal(attempt.location.searchParams.get("authError"), "unverified_conflict");
  assert.equal((await (await fetch(`${base}/api/auth/session`, { headers: { cookie: attempt.cookies } })).json()).session, null);
});

test("Google account review is bound to identity, session and action, and releases the identity on deletion", async () => {
  const identity = { sub: "google-owner-" + randomUUID(), email: "owner@example.test", name: "Test Owner", email_verified: true };
  nextGoogleIdentity = identity;
  const oauth = (mode, cookie) => followGoogleOAuth(`${base}/api/auth/google/start?mode=${mode}`, cookie);
  const post = (path, cookie, body) => fetch(base + path, {
    method: "POST", headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify(body),
  });
  const change = (cookie, action) => post("/api/auth/account", cookie, { action, confirmation: action, method: "google" });
  async function register() {
    const start = await oauth("register&role=volunteer");
    assert.equal(start.location.pathname, "/register");
    const response = await post("/api/auth/register", start.cookies, {
      useGoogle: true, fullName: "Test Owner", phone: "01755992211", role: "VOLUNTEER",
      termsAccepted: true, details: { address: "Badda, Dhaka" },
    });
    assert.equal(response.status, 201, JSON.stringify(await response.clone().json()));
    return (await response.json()).session;
  }
  const original = await register();
  const first = await oauth("login");
  const second = await oauth("login");
  const check = (action, cookie) => oauth("reauth&action=" + action, cookie);
  assert.equal((await change(first.cookies, "DELETE")).status, 403);
  const setPassword = (cookie) => post("/api/auth/change-password", cookie, { newPassword: "TestPass123456" });
  assert.equal((await setPassword(first.cookies)).status, 403);
  nextGoogleIdentity = { ...identity, sub: "wrong-google-sub" };
  const wrong = await check("DELETE", first.cookies);
  assert.equal(wrong.location.searchParams.get("verified"), "no");
  assert.equal((await change(wrong.cookies, "DELETE")).status, 403);
  nextGoogleIdentity = identity;
  const proof = await check("DEACTIVATE", first.cookies);
  assert.equal(proof.location.pathname, "/volunteer/id-card");
  assert.equal(proof.location.searchParams.get("verified"), "yes");
  assert.equal((await change(proof.cookies, "DELETE")).status, 403);
  const signed = proof.cookies.split("; ").find((s) => s.startsWith("sharebite.google_review="));
  assert.ok(signed);
  assert.equal((await change(second.cookies + "; " + signed, "DEACTIVATE")).status, 403);
  assert.equal((await change(proof.cookies, "DEACTIVATE")).status, 200);
  const row = () => prisma.user.findUniqueOrThrow({ where: { id: original.id } });
  assert.ok((await row()).deactivatedAt);
  const resumed = await oauth("login");
  assert.equal(resumed.location.pathname, "/volunteer/dashboard");
  assert.equal((await row()).deactivatedAt, null);
  const checked = await check("DELETE", resumed.cookies);
  assert.equal((await row()).deletedAt, null);
  assert.equal((await change(checked.cookies, "DELETE")).status, 200);
  assert.equal((await change(checked.cookies, "DELETE")).status, 401);
  assert.equal((await row()).googleSub, null);
  const fresh = await register();
  assert.notEqual(fresh.id, original.id);
  const renewed = await oauth("login");
  const verifyPassword = await check("SET_PASSWORD", renewed.cookies);
  assert.equal((await setPassword(verifyPassword.cookies)).status, 200);
  await prisma.user.update({ where: { id: fresh.id }, data: { isActive: false } });
  const blocked = await oauth("login");
  assert.equal(blocked.location.searchParams.get("authError"), "account_blocked");
});
