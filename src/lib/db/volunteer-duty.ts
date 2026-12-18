import type { Prisma, VolunteerProfile } from "@prisma/client";
import type { VolunteerDuty } from "@/features/volunteer-dashboard/volunteer-duty";

import { expirePendingPickups } from "./rescue";
import { activeVolunteerMission } from "./rescue-access";
import { lockActiveAccount } from "./account-access";

export async function lockedVolunteerProfile(tx: Prisma.TransactionClient, userId: string, profileId: string) {
  await lockActiveAccount(tx, userId);
  return tx.volunteerProfile.findUniqueOrThrow({ where: { id: profileId, userId } });
}

// Caller holds the same rider account lock used when accepting a dispatch.
export async function currentDutyMission(tx: Prisma.TransactionClient, volunteerProfileId: string) {
  const where = { volunteerProfileId, ...activeVolunteerMission };
  const mission = await tx.claim.findFirst({
    where,
    select: { id: true, donationId: true, status: true, donation: { select: { windowEnd: true, safePickupDeadline: true } } },
  });
  const now = new Date();
  if (mission?.status !== "ASSIGNED" ||
      (mission.donation.windowEnd > now && mission.donation.safePickupDeadline > now)) return mission;
  await expirePendingPickups(tx, [mission], now);
  return tx.claim.findFirst({ where, select: { id: true } });
}

export function volunteerDutyDto(profile: Pick<VolunteerProfile, "id" | "isOnDuty" | "dutyStartedAt" | "dutyVersion" | "verificationStatus">, activeClaimId?: string): VolunteerDuty {
  return { volunteerProfileId: profile.id, isOnDuty: profile.isOnDuty, startedAt: profile.dutyStartedAt?.toISOString() ?? null,
    version: profile.dutyVersion, canGoOnDuty: profile.verificationStatus === "VERIFIED", hasActiveMission: Boolean(activeClaimId),
    activeMissionId: activeClaimId ? `mission-${activeClaimId}` : null };
}
