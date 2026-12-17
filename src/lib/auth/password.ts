import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;
const PREFIX = "scrypt";

function deriveScrypt(password: string, salt: Buffer, params: { N: number; r: number; p: number }): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, { N: params.N, r: params.r, p: params.p, maxmem: 64 * 1024 * 1024 }, (err, derived) => {
      if (err) reject(err);
      else resolve(derived);
    });
  });
}

export function isPasswordHashed(stored: string | null | undefined): boolean {
  return Boolean(stored && stored.startsWith(`${PREFIX}$`));
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await deriveScrypt(password, salt, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P });
  return `${PREFIX}$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("hex")}$${derived.toString("hex")}`;
}

export async function verifyPassword(
  candidate: string,
  stored: string | null | undefined,
): Promise<{ valid: boolean; needsUpgrade: boolean }> {
  if (!stored || !candidate) return { valid: false, needsUpgrade: false };

  if (stored.startsWith(`${PREFIX}$`)) {
    const parts = stored.split("$");
    if (parts.length !== 6) return { valid: false, needsUpgrade: false };
    const [, nRaw, rRaw, pRaw, saltHex, hashHex] = parts;
    const N = Number(nRaw);
    const r = Number(rRaw);
    const p = Number(pRaw);
    if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p) || N < 1024 || r < 1 || p < 1) {
      return { valid: false, needsUpgrade: false };
    }
    try {
      const salt = Buffer.from(saltHex, "hex");
      const expected = Buffer.from(hashHex, "hex");
      if (!salt.length || expected.length !== KEY_LENGTH) return { valid: false, needsUpgrade: false };
      const actual = await deriveScrypt(candidate, salt, { N, r, p });
      return { valid: actual.length === expected.length && timingSafeEqual(actual, expected), needsUpgrade: false };
    } catch {
      return { valid: false, needsUpgrade: false };
    }
  }

  // Legacy / test-seeded plaintext accounts upgrade transparently to scrypt on first successful sign-in.
  const left = createHash("sha256").update(candidate, "utf8").digest();
  const right = createHash("sha256").update(stored, "utf8").digest();
  const match = timingSafeEqual(left, right);
  return { valid: match, needsUpgrade: match };
}
