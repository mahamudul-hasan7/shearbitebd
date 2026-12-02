import { Prisma } from "@prisma/client";
import { ApiError } from "@/lib/api";
import { DEMO_EMAILS, isDemoAccount, SHOWCASE_DONATION_IDS, SHOWCASE_REQUEST_IDS } from "@/lib/demo-data";
import { prisma } from "@/lib/prisma";
import type { Achievements, LeaderboardEntry } from "@/features/achievements/achievements";
import type { AuthAccount } from "./accounts";

const realAccount: Prisma.UserWhereInput = { NOT: { email: { in: [...DEMO_EMAILS], mode: "insensitive" } } };

const realDonation: Prisma.DonationWhereInput = {
  status: "DISTRIBUTED",
  id: { notIn: [...SHOWCASE_DONATION_IDS] },
  donor: { user: realAccount },
};

function completedClaim(distributedAt: Prisma.DateTimeFilter): Prisma.ClaimWhereInput {
  return {
    status: "DISTRIBUTED",
    distributionRecord: { is: { distributedAt, mealsDistributed: { gt: 0 } } },
    ngo: { user: realAccount },
    AND: [
      { OR: [{ volunteerProfileId: null }, { volunteer: { user: realAccount } }] },
      { OR: [{ foodRequestId: null }, { foodRequestId: { notIn: [...SHOWCASE_REQUEST_IDS] } }] },
      { OR: [{ deliveryReceipt: null }, { deliveryReceipt: { verificationMethod: { not: "DEMO" } } }] },
    ],
  };
}

function leaderboard(
  scores: { profileId: string; rescues: number }[],
  viewerId: string,
  monthStart: Date,
): NonNullable<Achievements["leaderboard"]> {
  scores.sort((a, b) => b.rescues - a.rescues || a.profileId.localeCompare(b.profileId));
  let rank = 0;
  let yourEntry: LeaderboardEntry | undefined;
  const entries: LeaderboardEntry[] = [];
  for (const [index, score] of scores.entries()) {
    if (score.rescues !== scores[index - 1]?.rescues) rank = index + 1;
    const entry = { rank, rescues: score.rescues, isYou: score.profileId === viewerId };
    if (entry.isYou) yourEntry = entry;
    if (index < 10) entries.push(entry);
  }
  return { monthStart: monthStart.toISOString(), entries, yourEntry };
}

function dhakaMonthStart(now: Date) {
  const utcOffsetMs = 6 * 60 * 60 * 1000;
  const local = new Date(now.getTime() + utcOffsetMs);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - utcOffsetMs);
}

export async function getAchievements(user: AuthAccount, includeLeaderboard: boolean): Promise<Achievements> {
  const profileId =
    user.role === "DONOR" ? user.donorProfileId :
    user.role === "NGO" ? user.ngoProfileId :
    user.role === "VOLUNTEER" ? user.volunteerProfileId : undefined;
  if (!profileId) throw new ApiError(403, "A donor, NGO or rider account is required.");

  const now = new Date();
  const monthStart = dhakaMonthStart(now);
  const demo = isDemoAccount(user.email);
  const allTime = completedClaim({ lte: now });
  const thisMonth = completedClaim({ gte: monthStart, lte: now });
  const activeAccount = { role: user.role, isActive: true, deletedAt: null };

  // Take both totals from the same snapshot when returning monthly standings.
  return prisma.$transaction(async db => {
    if (user.role === "DONOR") {
      const completedRescues = await db.donation.count({
        where: { ...realDonation, donorProfileId: profileId, claims: { some: allTime } },
      });
      if (!includeLeaderboard) return { completedRescues, demo };
      const scores = await db.donation.groupBy({
        by: ["donorProfileId"],
        where: {
          ...realDonation,
          donor: { user: { ...realAccount, ...activeAccount } },
          claims: { some: thisMonth },
        },
        _count: { _all: true },
      });
      return {
        completedRescues,
        demo,
        leaderboard: leaderboard(scores.map(row => ({
          profileId: row.donorProfileId, rescues: row._count._all,
        })), profileId, monthStart),
      };
    }

    const field = user.role === "NGO" ? "ngoProfileId" : "volunteerProfileId";
    const completedRescues = await db.claim.count({
      where: { AND: [allTime, { donation: realDonation, [field]: profileId }] },
    });
    if (!includeLeaderboard) return { completedRescues, demo };
    const scores = await db.claim.groupBy({
      by: [field],
      where: {
        AND: [
          thisMonth,
          { donation: realDonation },
          user.role === "NGO" ? { ngo: { user: activeAccount } } : { volunteer: { user: activeAccount } },
        ],
      },
      _count: { _all: true },
    });
    return {
      completedRescues,
      demo,
      leaderboard: leaderboard(scores.flatMap(row => {
        const id = row[field];
        return id ? [{ profileId: id, rescues: row._count._all }] : [];
      }), profileId, monthStart),
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}
