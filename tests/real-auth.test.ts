import assert from "node:assert/strict";
import { createSign, generateKeyPairSync } from "node:crypto";
import http from "node:http";
import net from "node:net";
import { test } from "node:test";
import {
  createGooglePopupCompletionResponse,
  createPkcePair,
  verifyGoogleIdToken,
} from "../src/lib/auth/google-oauth";
import { sendOtpEmail } from "../src/lib/auth/mailer";
import { hashPassword, isPasswordHashed, verifyPassword } from "../src/lib/auth/password";
import { signPayload, verifySignedPayload } from "../src/lib/auth/signing";

process.env.OTP_SECRET = process.env.OTP_SECRET || "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

test("scrypt password hashing creates unique salted hashes and detects legacy plaintext", async () => {
  const hashA = await hashPassword("SecretPass123");
  const hashB = await hashPassword("SecretPass123");
  assert.notEqual(hashA, hashB);
  assert.equal(isPasswordHashed(hashA), true);
  assert.deepEqual(await verifyPassword("SecretPass123", hashA), { valid: true, needsUpgrade: false });
  assert.deepEqual(await verifyPassword("WrongPass123", hashA), { valid: false, needsUpgrade: false });
  assert.deepEqual(await verifyPassword("Demo1234", "Demo1234"), { valid: true, needsUpgrade: true });
  assert.deepEqual(await verifyPassword("Demo1234", "scrypt$bad$format"), { valid: false, needsUpgrade: false });
});

test("signed payloads reject tampering and expiration", () => {
  const token = signPayload("google_pending", { sub: "123", exp: Date.now() + 60_000 });
  assert.equal(verifySignedPayload<{ sub: string }>("google_pending", token)?.sub, "123");
  assert.equal(verifySignedPayload("other_purpose", token), undefined);
  assert.equal(verifySignedPayload("google_pending", token.slice(0, -1) + (token.endsWith("a") ? "b" : "a")), undefined);
  const expired = signPayload("google_pending", { sub: "123", exp: Date.now() - 1000 });
  assert.equal(verifySignedPayload("google_pending", expired), undefined);
});

test("Google PKCE and RSA-2048 JWKS verification validate authentic tokens and reject forged ones", async () => {
  const pkce = createPkcePair();
  assert.ok(pkce.verifier.length >= 43);
  assert.ok(pkce.challenge.length >= 43);
  assert.notEqual(pkce.verifier, pkce.challenge);

  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = publicKey.export({ format: "jwk" });
  const kid = "test-google-key-1";

  const jwksServer = http.createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "public, max-age=60" });
    res.end(JSON.stringify({ keys: [{ ...jwk, kid, alg: "RS256", use: "sig" }] }));
  });
  await new Promise<void>((resolve) => jwksServer.listen(0, "127.0.0.1", () => resolve()));
  const { port } = jwksServer.address() as net.AddressInfo;
  const jwksUrl = `http://127.0.0.1:${port}/certs`;

  function signJwt(payloadOverrides: Record<string, unknown>, key = privateKey) {
    const header = Buffer.from(JSON.stringify({ alg: "RS256", kid, typ: "JWT" })).toString("base64url");
    const payload = Buffer.from(
      JSON.stringify({
        iss: "https://accounts.google.com",
        aud: "test-client-id.apps.googleusercontent.com",
        sub: "google-sub-999",
        email: "Student.User@gmail.com",
        email_verified: true,
        name: "Student User",
        nonce: "nonce-xyz",
        exp: Math.floor(Date.now() / 1000) + 300,
        ...payloadOverrides,
      }),
    ).toString("base64url");
    const signer = createSign("RSA-SHA256");
    signer.update(`${header}.${payload}`);
    signer.end();
    const signature = signer.sign(key).toString("base64url");
    return `${header}.${payload}.${signature}`;
  }

  try {
    const valid = await verifyGoogleIdToken(signJwt({}), {
      expectedAudience: "test-client-id.apps.googleusercontent.com",
      expectedNonce: "nonce-xyz",
      jwksUrl,
    });
    assert.equal(valid.email, "student.user@gmail.com");
    assert.equal(valid.sub, "google-sub-999");

    await assert.rejects(
      () => verifyGoogleIdToken(signJwt({ nonce: "wrong" }), { expectedAudience: "test-client-id.apps.googleusercontent.com", expectedNonce: "nonce-xyz", jwksUrl }),
      /nonce/,
    );
    await assert.rejects(
      () => verifyGoogleIdToken(signJwt({ email_verified: false }), { expectedAudience: "test-client-id.apps.googleusercontent.com", expectedNonce: "nonce-xyz", jwksUrl }),
      /verified/,
    );
    const otherKey = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
    await assert.rejects(
      () => verifyGoogleIdToken(signJwt({}, otherKey), { expectedAudience: "test-client-id.apps.googleusercontent.com", expectedNonce: "nonce-xyz", jwksUrl }),
      /signature/,
    );
  } finally {
    await new Promise<void>((resolve) => jwksServer.close(() => resolve()));
  }
});

test("SMTP client delivers multipart OTP emails to loopback SMTP server", async () => {
  let receivedData = "";
  const smtpServer = net.createServer((socket) => {
    let inData = false;
    let buffer = "";
    socket.write("220 localhost SMTP ready\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      if (inData) {
        const endIdx = buffer.indexOf("\r\n.\r\n");
        if (endIdx !== -1) {
          receivedData = buffer.slice(0, endIdx);
          buffer = buffer.slice(endIdx + 5);
          inData = false;
          socket.write("250 2.0.0 OK queued\r\n");
        }
        return;
      }
      while (buffer.includes("\r\n")) {
        const idx = buffer.indexOf("\r\n");
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        if (line.startsWith("EHLO")) socket.write("250-localhost\r\n250 AUTH PLAIN\r\n");
        else if (line.startsWith("AUTH PLAIN")) socket.write("235 Authentication succeeded\r\n");
        else if (line.startsWith("MAIL FROM") || line.startsWith("RCPT TO")) socket.write("250 OK\r\n");
        else if (line === "DATA") {
          inData = true;
          socket.write("354 End data with <CR><LF>.<CR><LF>\r\n");
          break;
        } else if (line === "QUIT") socket.write("221 Bye\r\n");
        else socket.write("500 Unknown command\r\n");
      }
    });
  });
  await new Promise<void>((resolve) => smtpServer.listen(0, "127.0.0.1", () => resolve()));
  const { port } = smtpServer.address() as net.AddressInfo;

  const prev = { ...process.env };
  delete process.env.RESEND_API_KEY;
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = String(port);
  process.env.SMTP_SECURE = "false";
  process.env.SMTP_USER = "noreply@sharebite.local";
  process.env.SMTP_PASS = "local-pass";

  try {
    await sendOtpEmail({ to: "donor@gmail.com", code: "482913", purpose: "REGISTER" });
    assert.match(receivedData, /To: <donor@gmail\.com>/);
    const decoded = receivedData
      .split("\r\n\r\n")
      .map((block) => {
        try {
          return Buffer.from(block.trim(), "base64").toString("utf8");
        } catch {
          return "";
        }
      })
      .join("\n");
    assert.match(decoded, /482913/);
    assert.match(decoded, /ShareBite BD/);
  } finally {
    Object.assign(process.env, prev);
    for (const k of ["SMTP_HOST", "SMTP_PORT", "SMTP_SECURE", "SMTP_USER", "SMTP_PASS"]) {
      if (prev[k] === undefined) delete process.env[k];
    }
    await new Promise<void>((resolve) => smtpServer.close(() => resolve()));
  }
});

test("Google popup completion HTML notifies opener cleanly and rejects unsafe redirect targets", async () => {
  const safeRes = createGooglePopupCompletionResponse("/donor/dashboard?welcome=1", "http://localhost:3000");
  assert.equal(safeRes.status, 200);
  assert.equal(safeRes.headers.get("cache-control"), "no-store");
  const safeHtml = await safeRes.text();
  assert.match(safeHtml, /sharebite:google-oauth/);
  assert.match(safeHtml, /\/donor\/dashboard\?welcome=1/);
  assert.match(safeHtml, /BroadcastChannel/);

  const unsafeRes = createGooglePopupCompletionResponse("https://evil.example/phish", "http://localhost:3000");
  const unsafeHtml = await unsafeRes.text();
  assert.doesNotMatch(unsafeHtml, /evil\.example/);
  assert.match(unsafeHtml, /"redirectTo":"\/login"/);
});
