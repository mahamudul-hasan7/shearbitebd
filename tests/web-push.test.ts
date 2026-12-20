import assert from "node:assert/strict";
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, verify } from "node:crypto";
import http from "node:http";
import type net from "node:net";
import { test } from "node:test";
import {
  createVapidAuthorizationHeader,
  encryptWebPushPayload,
  generateVapidKeyPair,
  isSafeNotificationUrl,
  sendWebPushMessage,
  validatePushSubscriptionInput,
} from "../src/lib/push/web-push";

function decryptAes128Gcm(body: Buffer, uaEcdh: ReturnType<typeof createECDH>, authSecret: Buffer): string {
  const salt = body.subarray(0, 16);
  const recordSize = body.readUInt32BE(16);
  assert.equal(recordSize, 4096);
  const idLen = body[20];
  assert.equal(idLen, 65);
  const asPublic = body.subarray(21, 21 + idLen);
  const uaPublic = uaEcdh.getPublicKey();
  const payloadWithTag = body.subarray(21 + idLen);
  const tag = payloadWithTag.subarray(payloadWithTag.length - 16);
  const ciphertext = payloadWithTag.subarray(0, payloadWithTag.length - 16);

  const sharedSecret = uaEcdh.computeSecret(asPublic);
  const ikmInfo = Buffer.concat([Buffer.from("WebPush: info\0", "utf8"), uaPublic, asPublic]);
  const ikm = Buffer.from(hkdfSync("sha256", sharedSecret, authSecret, ikmInfo, 32));
  const cek = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0", "utf8"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0", "utf8"), 12));

  const decipher = createDecipheriv("aes-128-gcm", cek, nonce);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  assert.equal(decrypted[decrypted.length - 1], 0x02);
  return decrypted.subarray(0, decrypted.length - 1).toString("utf8");
}

test("VAPID keypair and ES256 Authorization JWT validate cryptographically", () => {
  const keys = generateVapidKeyPair();
  const pubBuf = Buffer.from(keys.publicKey, "base64url");
  const privBuf = Buffer.from(keys.privateKey, "base64url");
  assert.equal(pubBuf.length, 65);
  assert.equal(pubBuf[0], 0x04);
  assert.equal(privBuf.length, 32);

  const header = createVapidAuthorizationHeader("https://fcm.googleapis.com/fcm/send/demo-token", {
    enabled: true,
    ...keys,
    subject: "mailto:admin@sharebite.local",
  });
  const match = /^vapid t=([^,]+), k=(.+)$/.exec(header);
  assert.ok(match);
  assert.equal(match[2], keys.publicKey);
  const [h, p, s] = match[1].split(".");
  const pubKeyObj = createPublicKey({
    key: {
      kty: "EC",
      crv: "P-256",
      x: pubBuf.subarray(1, 33).toString("base64url"),
      y: pubBuf.subarray(33, 65).toString("base64url"),
    },
    format: "jwk",
  });
  assert.equal(
    verify("sha256", Buffer.from(`${h}.${p}`, "ascii"), { key: pubKeyObj, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url")),
    true,
  );
  const claims = JSON.parse(Buffer.from(p, "base64url").toString("utf8")) as { aud: string; sub: string };
  assert.equal(claims.aud, "https://fcm.googleapis.com");
  assert.equal(claims.sub, "mailto:admin@sharebite.local");
});

test("RFC 8291 aes128gcm encrypted Web Push payload decrypts cleanly", () => {
  const ua = createECDH("prime256v1");
  const uaPub = ua.generateKeys();
  const auth = randomBytes(16);
  const message = JSON.stringify({
    title: "ShareBite BD",
    body: "খাবার ক্লেইম করা হয়েছে!",
    url: "/donor/donations/abc",
  });
  const encrypted = encryptWebPushPayload(message, uaPub.toString("base64url"), auth.toString("base64url"));
  const decrypted = decryptAes128Gcm(encrypted, ua, auth);
  assert.equal(decrypted, message);
});

test("push validation rejects unsafe URLs and delivers encrypted HTTP push to loopback service", async () => {
  assert.equal(isSafeNotificationUrl("/donor/notifications"), true);
  assert.equal(isSafeNotificationUrl("https://evil.example"), false);
  assert.equal(isSafeNotificationUrl("//evil.example"), false);

  const badSub = validatePushSubscriptionInput({
    endpoint: "http://evil.example/push",
    keys: { p256dh: "bad", auth: "bad" },
  });
  assert.ok("error" in badSub);

  const ua = createECDH("prime256v1");
  const uaPub = ua.generateKeys().toString("base64url");
  const auth = randomBytes(16);
  const vapid = { enabled: true, ...generateVapidKeyPair(), subject: "mailto:admin@sharebite.local" };
  let receivedBody = Buffer.alloc(0);
  let receivedAuth = "";
  let receivedEncoding = "";
  let responseCode = 201;

  const server = http.createServer((req, res) => {
    receivedAuth = String(req.headers.authorization || "");
    receivedEncoding = String(req.headers["content-encoding"] || "");
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      receivedBody = Buffer.concat(chunks);
      res.writeHead(responseCode);
      res.end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const { port } = server.address() as net.AddressInfo;

  try {
    const endpoint = `http://127.0.0.1:${port}/push/sub-1`;
    const okRes = await sendWebPushMessage(
      { endpoint, p256dh: uaPub, auth: auth.toString("base64url") },
      { title: "ShareBite BD Test", body: "Live push alert works!", url: "/donor/notifications" },
      vapid,
    );
    assert.deepEqual(okRes, { ok: true, status: 201, gone: false });
    assert.equal(receivedEncoding, "aes128gcm");
    assert.match(receivedAuth, /^vapid t=/);
    const decoded = JSON.parse(decryptAes128Gcm(receivedBody, ua, auth)) as { title: string; url: string };
    assert.equal(decoded.title, "ShareBite BD Test");
    assert.equal(decoded.url, "/donor/notifications");

    responseCode = 410;
    const goneRes = await sendWebPushMessage(
      { endpoint, p256dh: uaPub, auth: auth.toString("base64url") },
      { title: "Expired", body: "Should mark gone" },
      vapid,
    );
    assert.deepEqual(goneRes, { ok: false, status: 410, gone: true });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
