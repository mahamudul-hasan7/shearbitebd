import fs from "node:fs";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { loadDatabaseEnv } from "./database-env.mjs";

loadDatabaseEnv();
const envFile = ".env.local";
const existing = fs.existsSync(envFile) ? fs.readFileSync(envFile, "utf8") : "";
const additions = [];

if (!process.env.OTP_SECRET) {
  if (/^OTP_SECRET\s*=/m.test(existing)) {
    throw new Error("Set OTP_SECRET to a nonempty random secret in .env.local.");
  }
  additions.push(`OTP_SECRET="${randomBytes(32).toString("hex")}"`);
  console.log("Local OTP signing secret configured.");
}

if (!process.env.VAPID_PUBLIC_KEY && !process.env.VAPID_PRIVATE_KEY) {
  if (!/^VAPID_PUBLIC_KEY\s*=/m.test(existing) && !/^VAPID_PRIVATE_KEY\s*=/m.test(existing)) {
    const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    const pubJwk = publicKey.export({ format: "jwk" });
    const privJwk = privateKey.export({ format: "jwk" });
    if (pubJwk.x && pubJwk.y && privJwk.d) {
      const rawPub = Buffer.concat([
        Buffer.from([0x04]),
        Buffer.from(pubJwk.x, "base64url"),
        Buffer.from(pubJwk.y, "base64url"),
      ]).toString("base64url");
      additions.push(`VAPID_PUBLIC_KEY="${rawPub}"`);
      additions.push(`VAPID_PRIVATE_KEY="${privJwk.d}"`);
      if (!/^VAPID_SUBJECT\s*=/m.test(existing)) {
        additions.push('VAPID_SUBJECT="mailto:admin@sharebite.local"');
      }
      console.log("Local Web Push VAPID keys configured.");
    }
  }
}

if (additions.length) {
  const prefix = existing && !existing.endsWith("\n") ? "\n" : "";
  fs.appendFileSync(envFile, `${prefix}${additions.join("\n")}\n`, { mode: 0o600 });
}
