import {
  createCipheriv,
  createECDH,
  createPrivateKey,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  sign,
  type JsonWebKey as NodeJsonWebKey,
} from "node:crypto";
import { prisma } from "@/lib/prisma";

export interface PushSubscriptionKeys {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushMessagePayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export interface VapidConfig {
  enabled: boolean;
  publicKey: string;
  privateKey: string;
  subject: string;
}

function envTrim(key: string): string {
  return process.env[key]?.trim() ?? "";
}

export function generateVapidKeyPair(): { publicKey: string; privateKey: string } {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const pubJwk = publicKey.export({ format: "jwk" }) as NodeJsonWebKey;
  const privJwk = privateKey.export({ format: "jwk" }) as NodeJsonWebKey;
  if (!pubJwk.x || !pubJwk.y || !privJwk.d) {
    throw new Error("Could not generate P-256 VAPID keys.");
  }
  const rawPub = Buffer.concat([
    Buffer.from([0x04]),
    Buffer.from(pubJwk.x, "base64url"),
    Buffer.from(pubJwk.y, "base64url"),
  ]);
  return {
    publicKey: rawPub.toString("base64url"),
    privateKey: privJwk.d,
  };
}

export function getVapidConfig(): VapidConfig {
  const publicKey = envTrim("VAPID_PUBLIC_KEY");
  const privateKey = envTrim("VAPID_PRIVATE_KEY");
  const subject = envTrim("VAPID_SUBJECT") || "mailto:admin@sharebite.local";
  let valid = false;
  if (publicKey && privateKey) {
    const pubBuf = Buffer.from(publicKey, "base64url");
    const privBuf = Buffer.from(privateKey, "base64url");
    valid = pubBuf.length === 65 && pubBuf[0] === 0x04 && privBuf.length === 32;
  }
  return { enabled: valid, publicKey, privateKey, subject };
}

export function isWebPushConfigured(): boolean {
  return getVapidConfig().enabled;
}

export function getVapidPublicKey(): string {
  const cfg = getVapidConfig();
  return cfg.enabled ? cfg.publicKey : "";
}

export function isSafeNotificationUrl(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.startsWith("/\\")
  );
}

export function validatePushEndpointUrl(endpoint: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    return "Invalid push subscription endpoint URL.";
  }
  const isLoopback = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost" || parsed.hostname === "::1";
  if (parsed.protocol === "https:") return null;
  if (parsed.protocol === "http:" && isLoopback && process.env.NODE_ENV !== "production") return null;
  if (parsed.protocol === "http:" && isLoopback && envTrim("ALLOW_LOOPBACK_PUSH") === "true") return null;
  return "Push endpoint must use HTTPS.";
}

export function validatePushSubscriptionInput(raw: unknown): PushSubscriptionKeys | { error: string } {
  if (!raw || typeof raw !== "object") return { error: "Missing push subscription object." };
  const record = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  const endpoint = typeof record.endpoint === "string" ? record.endpoint.trim() : "";
  const p256dh = typeof record.keys?.p256dh === "string" ? record.keys.p256dh.trim() : "";
  const auth = typeof record.keys?.auth === "string" ? record.keys.auth.trim() : "";
  if (!endpoint || endpoint.length > 2048) return { error: "Invalid push endpoint." };
  const endpointErr = validatePushEndpointUrl(endpoint);
  if (endpointErr) return { error: endpointErr };
  const pubBuf = Buffer.from(p256dh, "base64url");
  const authBuf = Buffer.from(auth, "base64url");
  if (pubBuf.length !== 65 || pubBuf[0] !== 0x04) return { error: "Invalid push encryption public key." };
  if (authBuf.length !== 16) return { error: "Invalid push auth secret." };
  return { endpoint, p256dh, auth };
}

export function createVapidAuthorizationHeader(endpoint: string, cfg: VapidConfig): string {
  const audience = new URL(endpoint).origin;
  const headerB64 = Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })).toString("base64url");
  const payloadB64 = Buffer.from(
    JSON.stringify({
      aud: audience,
      exp: Math.floor(Date.now() / 1000) + 12 * 3600,
      sub: cfg.subject,
    }),
  ).toString("base64url");
  const rawPub = Buffer.from(cfg.publicKey, "base64url");
  const privateKey = createPrivateKey({
    key: {
      kty: "EC",
      crv: "P-256",
      x: rawPub.subarray(1, 33).toString("base64url"),
      y: rawPub.subarray(33, 65).toString("base64url"),
      d: cfg.privateKey,
    },
    format: "jwk",
  });
  const sig = sign("sha256", Buffer.from(`${headerB64}.${payloadB64}`, "ascii"), {
    key: privateKey,
    dsaEncoding: "ieee-p1363",
  });
  return `vapid t=${headerB64}.${payloadB64}.${sig.toString("base64url")}, k=${cfg.publicKey}`;
}

export function encryptWebPushPayload(
  payload: string,
  subscriberPublicKeyB64: string,
  subscriberAuthB64: string,
): Buffer {
  const uaPublic = Buffer.from(subscriberPublicKeyB64, "base64url");
  const authSecret = Buffer.from(subscriberAuthB64, "base64url");
  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) {
    throw new Error("Subscriber p256dh key must be an uncompressed 65-byte P-256 point.");
  }
  if (authSecret.length !== 16) {
    throw new Error("Subscriber auth secret must be 16 bytes.");
  }

  const ecdh = createECDH("prime256v1");
  const asPublic = ecdh.generateKeys();
  const sharedSecret = ecdh.computeSecret(uaPublic);
  const salt = randomBytes(16);

  const ikmInfo = Buffer.concat([Buffer.from("WebPush: info\0", "utf8"), uaPublic, asPublic]);
  const ikm = Buffer.from(hkdfSync("sha256", sharedSecret, authSecret, ikmInfo, 32));
  const cek = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0", "utf8"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0", "utf8"), 12));

  // RFC 8188 single-record delimiter byte 0x02 marks final record with zero trailing padding.
  const plaintext = Buffer.concat([Buffer.from(payload, "utf8"), Buffer.from([0x02])]);
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);

  const recordSize = Buffer.alloc(4);
  recordSize.writeUInt32BE(4096, 0);
  const header = Buffer.concat([salt, recordSize, Buffer.from([asPublic.length]), asPublic]);
  return Buffer.concat([header, ciphertext]);
}

export async function sendWebPushMessage(
  subscription: PushSubscriptionKeys,
  message: PushMessagePayload,
  cfg = getVapidConfig(),
): Promise<{ ok: boolean; status: number; gone: boolean }> {
  if (!cfg.enabled) return { ok: false, status: 503, gone: false };
  const safePayload = JSON.stringify({
    title: message.title.slice(0, 120),
    body: message.body.slice(0, 260),
    url: isSafeNotificationUrl(message.url) ? message.url : "/",
    tag: message.tag?.slice(0, 80) || "sharebite-update",
  });
  const body = encryptWebPushPayload(safePayload, subscription.p256dh, subscription.auth);
  const authHeader = createVapidAuthorizationHeader(subscription.endpoint, cfg);

  const response = await fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      Authorization: authHeader,
      "Content-Type": "application/octet-stream",
      "Content-Encoding": "aes128gcm",
      TTL: "86400",
      Urgency: "high",
    },
    body: new Uint8Array(body),
    signal: AbortSignal.timeout(10_000),
  });
  return {
    ok: response.ok,
    status: response.status,
    gone: response.status === 404 || response.status === 410,
  };
}

export async function dispatchPushToUsers(
  userIds: string[],
  message: PushMessagePayload,
): Promise<{ sent: number; failed: number; removed: number }> {
  const cfg = getVapidConfig();
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  if (!cfg.enabled || !uniqueIds.length) {
    return { sent: 0, failed: 0, removed: 0 };
  }

  let subscriptions: Array<{ id: string; endpoint: string; p256dh: string; auth: string }> = [];
  try {
    subscriptions = await prisma.pushSubscription.findMany({
      where: { userId: { in: uniqueIds } },
      select: { id: true, endpoint: true, p256dh: true, auth: true },
    });
  } catch {
    return { sent: 0, failed: 0, removed: 0 };
  }
  if (!subscriptions.length) return { sent: 0, failed: 0, removed: 0 };

  let sent = 0;
  let failed = 0;
  const expiredIds: string[] = [];

  const results = await Promise.allSettled(
    subscriptions.map((sub) => sendWebPushMessage(sub, message, cfg)),
  );
  results.forEach((result, index) => {
    if (result.status === "fulfilled") {
      if (result.value.ok) sent++;
      else {
        failed++;
        if (result.value.gone) expiredIds.push(subscriptions[index].id);
      }
    } else {
      failed++;
    }
  });

  if (expiredIds.length) {
    await prisma.pushSubscription.deleteMany({ where: { id: { in: expiredIds } } }).catch(() => undefined);
  }
  return { sent, failed, removed: expiredIds.length };
}

export function fireAndForgetPush(userIds: string[], message: PushMessagePayload): void {
  if (!isWebPushConfigured() || !userIds.length) return;
  void dispatchPushToUsers(userIds, message).catch(() => undefined);
}
