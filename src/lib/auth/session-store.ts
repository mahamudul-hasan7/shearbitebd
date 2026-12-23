import { disabledDemoIdentity } from "@/lib/auth/demo-mode";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { accountInclude, toAuthAccount, type AuthAccount } from "@/lib/db/accounts";
import type { MockAuthSession } from "@/features/auth/types";

export const SESSION_COOKIE = "sharebite.session";
const SESSION_LIFETIME = 12 * 60 * 60;
const REMEMBER_LIFETIME = 30 * 24 * 60 * 60;

export function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function publicUser(user: AuthAccount) {
  return {
    id: user.id, email: user.email, displayName: user.displayName, role: user.role,
    phone: user.phone, profile: user.profile, createdAt: user.createdAt,
    donorProfileId: user.donorProfileId, ngoProfileId: user.ngoProfileId, volunteerProfileId: user.volunteerProfileId,
  };
}

export async function createSession(userId: string, remember: boolean, previousToken?: string, userAgent?: string, reactivationVersion?: number) {
  const token = randomBytes(32).toString("hex");
  const maxAge = remember ? REMEMBER_LIFETIME : SESSION_LIFETIME;
  const createdAt = new Date();
  const cleanAgent = userAgent?.replace(/[\r\n]+/g, " ").trim().slice(0, 180) || null;
  const allowed = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR NO KEY UPDATE`;
    const owner = await tx.user.findUnique({
      where: { id: userId },
      select: { isActive: true, deletedAt: true, deactivatedAt: true, accessVersion: true },
    });
    if (!owner || owner.deletedAt) return false;
    if (!owner.isActive) {
      // Only a successful sign-in that observed this exact pause can undo it.
      if (!owner.deactivatedAt || owner.accessVersion !== reactivationVersion) return false;
      await tx.user.update({
        where: { id: userId },
        data: { isActive: true, deactivatedAt: null, accessVersion: { increment: 1 } },
      });
      await tx.userAccessAudit.create({
        data: {
          targetUserId: userId, actorUserId: userId, actorLabel: "Account owner",
          action: "REACTIVATE", note: "Reactivated at sign-in", submissionKey: randomUUID(),
          previousVersion: owner.accessVersion, previousActive: false,
        },
      });
    }
    if (previousToken) await tx.authSession.deleteMany({ where: { tokenHash: tokenHash(previousToken) } });
    await tx.authSession.deleteMany({ where: { expiresAt: { lte: createdAt } } });
    await tx.authSession.create({
      data: {
        tokenHash: tokenHash(token),
        userId,
        userAgent: cleanAgent,
        createdAt,
        lastSeenAt: createdAt,
        expiresAt: new Date(createdAt.getTime() + maxAge * 1000),
      },
    });
    return true;
  });
  if (!allowed) return undefined;
  return { token, maxAge, createdAt: createdAt.toISOString() };
}

export async function resolveSession(token: string | undefined): Promise<{ user: AuthAccount; session: MockAuthSession } | undefined> {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return undefined;
  const stored = await prisma.authSession.findUnique({ where: { tokenHash: tokenHash(token) }, include: { user: { include: accountInclude } } });
  if (!stored || stored.expiresAt.getTime() <= Date.now() || !stored.user.isActive || stored.user.deletedAt || disabledDemoIdentity(stored.user.email)) return undefined;
  const user = toAuthAccount(stored.user);
  return { user, session: {
    id: user.id, email: user.email, displayName: user.displayName, role: user.role, signedInAt: stored.createdAt.toISOString(),
    donorProfileId: user.donorProfileId, ngoProfileId: user.ngoProfileId, volunteerProfileId: user.volunteerProfileId,
    emailVerified: user.emailVerified,
    googleConnected: user.googleConnected,
    hasPassword: user.hasPassword,
  } };
}

export function sessionUiId(storedTokenHash: string): string {
  return createHash("sha256").update(`ui|${storedTokenHash}`).digest("hex").slice(0, 24);
}

export async function listUserSessions(userId: string, currentToken?: string) {
  const currentHash = currentToken && /^[a-f0-9]{64}$/.test(currentToken) ? tokenHash(currentToken) : undefined;
  const rows = await prisma.authSession.findMany({
    where: { userId, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    select: { tokenHash: true, userAgent: true, createdAt: true, lastSeenAt: true, expiresAt: true },
  });
  return rows.map((row) => ({
    id: sessionUiId(row.tokenHash),
    current: row.tokenHash === currentHash,
    userAgent: row.userAgent || "Browser session",
    createdAt: row.createdAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
  }));
}

export async function revokeOtherUserSessions(userId: string, currentToken: string | undefined): Promise<number> {
  const currentHash = currentToken && /^[a-f0-9]{64}$/.test(currentToken) ? tokenHash(currentToken) : undefined;
  const deleted = await prisma.authSession.deleteMany({
    where: currentHash ? { userId, tokenHash: { not: currentHash } } : { userId },
  });
  return deleted.count;
}

export async function revokeUserSessionById(userId: string, targetUiId: string): Promise<boolean> {
  const rows = await prisma.authSession.findMany({
    where: { userId },
    select: { tokenHash: true },
  });
  const match = rows.find((row) => sessionUiId(row.tokenHash) === targetUiId);
  if (!match) return false;
  await prisma.authSession.deleteMany({ where: { userId, tokenHash: match.tokenHash } });
  return true;
}

export async function revokeSession(token: string | undefined) {
  if (token) await prisma.authSession.deleteMany({ where: { tokenHash: tokenHash(token) } });
}
