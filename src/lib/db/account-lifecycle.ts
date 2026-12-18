import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { ApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { lockActiveAccount } from "./account-access";

const active = [
  "RESERVED",
  "ASSIGNED",
  "PICKED_UP",
  "DELIVERED",
  "DISPUTED",
] as const;
export const openRequestStatuses = [
  "DRAFT",
  "PENDING_REVIEW",
  "FINDING_MATCH",
  "MATCHED",
] as const;
function rescueWhere(id: string): Prisma.ClaimWhereInput {
  return {
    status: { in: [...active] },
    OR: [
      { donation: { donor: { userId: id } } },
      { ngo: { userId: id } },
      { volunteer: { userId: id } },
    ],
  };
}
export async function activity(tx: Prisma.TransactionClient, id: string) {
  const [rescues, openDonations, openRequests] = await Promise.all([
    tx.claim.findMany({ where: rescueWhere(id), select: { status: true } }),
    tx.donation.count({
      where: {
        donor: { userId: id },
        status: { in: ["DRAFT", "AVAILABLE", "PUBLISHED"] },
      },
    }),
    tx.foodRequest.count({
      where: {
        ngo: { userId: id },
        status: { in: [...openRequestStatuses] },
      },
    }),
  ]);
  const awaitingDistribution = rescues.filter((row) => row.status === "DELIVERED").length;
  return { activeRescues: rescues.length, openDonations, openRequests, awaitingDistribution };
}

// The owner has already been locked. Serialize with a partner claiming their food.
export async function lockAccountWork(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT d.id FROM donations d JOIN donor_profiles p ON p.id = d."donorProfileId" WHERE p."userId" = ${id} ORDER BY d.id FOR UPDATE OF d`;
  await tx.$queryRaw`SELECT r.id FROM food_requests r JOIN ngo_profiles p ON p.id = r."ngoProfileId" WHERE p."userId" = ${id} ORDER BY r.id FOR UPDATE OF r`;
}

// Preserve the keys used for impact totals, evidence and audit history.
// Scrub login, profile and handover identities for both removal paths.
export async function retireIdentity(tx: Prisma.TransactionClient, user: { id: string; email: string }) {
  const { id } = user;
  const removed = "Deleted account";
  await tx.emailOtpChallenge.deleteMany({ where: { email: user.email } });
  await tx.accountReview.updateMany({
    where: { verificationDocument: { ownerId: id } }, data: { verificationDocumentId: null },
  });
  await tx.verificationDocument.deleteMany({ where: { ownerId: id } });
  await tx.photoAsset.deleteMany({ where: { ownerId: id, attachedAt: null } });
  await tx.supportTicket.deleteMany({ where: { userId: id } });
  await tx.notification.deleteMany({ where: { userId: id } });
  await tx.address.updateMany({
    where: { ownerId: id },
    data: { label: removed, addressLine: removed, area: "", division: "", district: "", postalCode: null,
      landmark: null, latitude: null, longitude: null },
  });
  await tx.donorProfile.updateMany({
    where: { userId: id }, data: { organizationName: null, bfsaCertNumber: null },
  });
  await tx.donation.updateMany({
    where: { donor: { userId: id } },
    data: { contactName: removed, contactPhone: "", contactEmail: null, directions: null,
      specialInstructions: null, pickupLatitude: null, pickupLongitude: null },
  });
  await tx.nGOTeamMember.deleteMany({ where: { ngoProfile: { userId: id } } });
  await tx.nGOProfile.updateMany({
    where: { userId: id },
    data: { organizationName: removed, registrationNumber: "", summary: "", mission: "", vision: "",
      values: [], galleryUrls: [], authorizedContactUserId: null, publicEmail: "", publicPhone: "",
      verificationDocName: null, serviceAreas: [] },
  });
  await tx.foodRequest.updateMany({
    where: { ngo: { userId: id } },
    data: { deliveryAddressLine: removed, deliveryLandmark: null, deliveryLatitude: null, deliveryLongitude: null,
      deliveryInstructions: null, supportingDocumentNames: [] },
  });
  await tx.claim.updateMany({
    where: { ngo: { userId: id } }, data: { deliveryAddressSnapshot: Prisma.DbNull },
  });
  await tx.distributionRecord.updateMany({
    where: { ngo: { userId: id } }, data: { addressSnapshot: Prisma.DbNull },
  });
  await tx.volunteerProfile.updateMany({
    where: { userId: id }, data: { identityDocumentName: null, serviceAreas: [], availability: [] },
  });
  await tx.claim.updateMany({
    where: { volunteer: { userId: id } },
    data: { volunteerLatitude: null, volunteerLongitude: null, volunteerGpsSession: null, volunteerLocationAt: null },
  });
  return {
    deletedAt: new Date(), displayName: removed, registrationDetails: {}, avatarUrl: null,
    username: null, password: null, passwordUpdatedAt: null, phone: null, normalizedPhone: null,
    email: `deleted-${randomUUID()}@accounts.invalid`, googleSub: null, emailVerifiedAt: null,
  } satisfies Prisma.UserUpdateInput;
}

export type AccountAction = "DEACTIVATE" | "DELETE";

export async function changeOwnAccess(
  id: string,
  sessionHash: string,
  action: AccountAction,
  proof: { passwordHash: string } | { googleSub: string },
) {
  await prisma.$transaction(async (tx) => {
    await lockActiveAccount(tx, id);
    const row = await tx.user.findUniqueOrThrow({ where: { id } });
    if (row.role === "ADMIN") throw new ApiError(403, "Admin accounts cannot be changed here.");
    const session = await tx.authSession.findFirst({
      where: { tokenHash: sessionHash, userId: id, expiresAt: { gt: new Date() } },
    });
    const verified = "passwordHash" in proof
      ? row.password === proof.passwordHash
      : row.googleSub === proof.googleSub;
    if (!session || !verified) throw new ApiError(403, "Verify your identity again.");

    await lockAccountWork(tx, id);
    const work = await activity(tx, id);
    if (row.role === "VOLUNTEER" && work.awaitingDistribution > 0 && work.activeRescues === work.awaitingDistribution)
      throw new ApiError(409, "Delivery is complete. Wait for the NGO to record distribution before changing your account.");
    if (work.activeRescues || work.openDonations || work.openRequests)
      throw new ApiError(409, "Finish or close your active work first.");

    await tx.authSession.deleteMany({ where: { userId: id } });
    await tx.volunteerProfile.updateMany({
      where: { userId: id },
      data: { isOnDuty: false, dutyStartedAt: null, dutyVersion: { increment: 1 } },
    });
    await tx.user.update({
      where: { id },
      data: {
        isActive: false, accessVersion: { increment: 1 },
        ...(action === "DELETE" ? await retireIdentity(tx, row) : { deactivatedAt: new Date() }),
      },
    });
    await tx.userAccessAudit.create({
      data: {
        targetUserId: id, actorUserId: id, actorLabel: "Account owner", action,
        submissionKey: randomUUID(), previousVersion: row.accessVersion, previousActive: true,
        note: action === "DELETE" ? "Deleted by account owner" : "Deactivated by account owner",
      },
    });
  });
}
