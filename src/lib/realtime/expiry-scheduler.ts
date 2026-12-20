import { prisma } from "@/lib/prisma";
import { expireOpenDonations } from "@/lib/db/rescue";
import { fireAndForgetPush } from "@/lib/push/web-push";
import { emitRescueEvent } from "@/lib/realtime/rescue-events";

const DEFAULT_INTERVAL_MS = 60_000;
const WARNING_WINDOW_MS = 30 * 60_000;

export interface ExpirySchedulerState {
  running: boolean;
  intervalMs: number;
  lastRunAt: string | null;
  lastWarningsSent: number;
  totalRuns: number;
  lastError: string | null;
}

const globalForScheduler = globalThis as unknown as {
  sharebiteExpiryTimer?: ReturnType<typeof setInterval>;
  sharebiteExpiryInFlight?: boolean;
  sharebiteExpiryState?: ExpirySchedulerState;
};

function ensureState(): ExpirySchedulerState {
  if (!globalForScheduler.sharebiteExpiryState) {
    globalForScheduler.sharebiteExpiryState = {
      running: false,
      intervalMs: DEFAULT_INTERVAL_MS,
      lastRunAt: null,
      lastWarningsSent: 0,
      totalRuns: 0,
      lastError: null,
    };
  }
  return globalForScheduler.sharebiteExpiryState;
}

export function getExpirySchedulerStatus(): ExpirySchedulerState {
  return { ...ensureState() };
}

export async function runExpirySweep(now = new Date()): Promise<{ warningsSent: number; checkedAt: string }> {
  const state = ensureState();
  if (globalForScheduler.sharebiteExpiryInFlight) {
    return { warningsSent: 0, checkedAt: now.toISOString() };
  }
  globalForScheduler.sharebiteExpiryInFlight = true;
  let warningsSent = 0;
  try {
    await expireOpenDonations();

    const soonCutoff = new Date(now.getTime() + WARNING_WINDOW_MS);
    const expiring = await prisma.donation.findMany({
      where: {
        status: { in: ["AVAILABLE", "RESERVED", "ASSIGNED"] },
        expiryWarningSentAt: null,
        OR: [
          { windowEnd: { gt: now, lte: soonCutoff } },
          { safePickupDeadline: { gt: now, lte: soonCutoff } },
        ],
      },
      include: {
        donor: { select: { userId: true } },
        claims: {
          where: { status: { in: ["RESERVED", "ASSIGNED"] } },
          take: 1,
          include: {
            ngo: { select: { userId: true } },
            volunteer: { select: { userId: true } },
          },
        },
      },
      take: 30,
    });

    let verifiedNgoUserIds: string[] | null = null;

    for (const donation of expiring) {
      // Atomic single-winner claim guarantees each batch warns at most once.
      const claimed = await prisma.donation.updateMany({
        where: { id: donation.id, expiryWarningSentAt: null },
        data: { expiryWarningSentAt: now },
      });
      if (!claimed.count) continue;

      const cutoffMs = Math.min(donation.windowEnd.getTime(), donation.safePickupDeadline.getTime());
      const minsLeft = Math.max(1, Math.round((cutoffMs - now.getTime()) / 60_000));
      const activeClaim = donation.claims[0];

      const targets = new Map<string, string>();
      targets.set(donation.donor.userId, `/donor/donations/${donation.id}`);

      if (activeClaim) {
        targets.set(activeClaim.ngo.userId, `/ngo/claims/${activeClaim.id}`);
        if (activeClaim.volunteer?.userId) {
          targets.set(activeClaim.volunteer.userId, `/volunteer/missions/${activeClaim.id}`);
        }
      } else {
        if (verifiedNgoUserIds === null) {
          const ngos = await prisma.nGOProfile.findMany({
            where: {
              verificationStatus: "VERIFIED",
              user: { isActive: true, deletedAt: null },
            },
            select: { userId: true },
            take: 40,
          });
          verifiedNgoUserIds = ngos.map((n) => n.userId);
        }
        for (const ngoUserId of verifiedNgoUserIds) {
          targets.set(ngoUserId, `/ngo/donations/${donation.id}`);
        }
      }

      const entries = [...targets.entries()];
      if (entries.length) {
        await prisma.notification.createMany({
          data: entries.map(([userId, href]) => ({
            userId,
            type: "SYSTEM",
            priority: "HIGH",
            title: "Food batch expiring soon",
            message: `${donation.title}: about ${minsLeft} min left before pickup cutoff.`,
            href,
          })),
        });
        for (const [userId, href] of entries) {
          fireAndForgetPush([userId], {
            title: "জরুরি সতর্কতা: খাবারের মেয়াদ শেষ হতে চলেছে",
            body: `${donation.title} — আর প্রায় ${minsLeft} মিনিট বাকি আছে।`,
            url: href,
            tag: `expiry-${donation.id}`,
          });
        }
      }

      emitRescueEvent("donation.expiring", `${donation.title} expires in ~${minsLeft} min`);
      warningsSent++;
    }

    state.lastRunAt = now.toISOString();
    state.lastWarningsSent = warningsSent;
    state.totalRuns += 1;
    state.lastError = null;
    return { warningsSent, checkedAt: state.lastRunAt };
  } catch (error) {
    state.lastError = error instanceof Error ? error.message : "Scheduler sweep failed.";
    return { warningsSent: 0, checkedAt: now.toISOString() };
  } finally {
    globalForScheduler.sharebiteExpiryInFlight = false;
  }
}

export function startExpiryScheduler(intervalMs = DEFAULT_INTERVAL_MS): void {
  if (
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.NODE_ENV === "test" ||
    process.env.DISABLE_EXPIRY_SCHEDULER === "true"
  ) {
    return;
  }
  if (globalForScheduler.sharebiteExpiryTimer) return;

  const state = ensureState();
  state.running = true;
  state.intervalMs = intervalMs;

  const timer = setInterval(() => {
    void runExpirySweep();
  }, intervalMs);
  if (typeof timer.unref === "function") timer.unref();
  globalForScheduler.sharebiteExpiryTimer = timer;
}
