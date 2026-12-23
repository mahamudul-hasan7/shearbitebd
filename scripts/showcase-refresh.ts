import { Prisma } from "@prisma/client";

export const showcaseInclude = { claims: { include: { incidentReports: true, photos: true, challenges: { select: { id: true } } } }, photos: true } satisfies Prisma.DonationInclude;
type Sample = Prisma.DonationGetPayload<{ include: typeof showcaseInclude }>;
type Request = Prisma.FoodRequestGetPayload<{ include: { claims: true } }>;

// Older installations seeded one assigned pickup. The caller has locked the
// sample users, donations and claims and verified the demo donor's ownership.
export async function retireSeedAssignment(
  tx: Prisma.TransactionClient, donations: Sample[], ngoId: string, riderId: string, now: Date,
) {
  const post = donations.find(d => d.id === "don_showcase_active_1");
  if (!post || post.title !== "Campus Lunch Packs" || post.photos.length || post.claims.length !== 1 ||
      post.preferredNgoProfileId || (post.status !== "ASSIGNED" && post.status !== "EXPIRED")) return;
  const claim = post.claims[0];
  // Reassignments use real acceptance times, not the seed's fixed five-minute offset.
  if (claim.id !== "clm_showcase_active_1" || claim.ngoProfileId !== ngoId ||
      claim.volunteerProfileId !== riderId || claim.routeStage !== "en_route_pickup" ||
      (claim.status !== "ASSIGNED" && claim.status !== "EXPIRED") ||
      claim.assignedAt?.getTime() !== claim.reservedAt.getTime() + 300_000 ||
      claim.foodRequestId || claim.pickedUpAt || claim.deliveredAt || claim.distributedAt ||
      claim.volunteerLocationAt || claim.volunteerGpsSession || claim.incidentHoldStatus ||
      claim.challenges.length || claim.photos.length || claim.incidentReports.length) return;

  const removed = await tx.claim.deleteMany({ where: {
    id: claim.id, donationId: post.id, messages: { none: {} },
    deliveryReceipt: null, distributionRecord: null, impactRecord: null,
  } });
  if (!removed.count) return;
  // Keep the locked snapshot in sync for the normal expired-window refresh below.
  post.claims = [];
  post.status = post.safePickupDeadline <= now || post.windowEnd <= now ? "EXPIRED" : "AVAILABLE";
  await tx.donation.update({ where: { id: post.id }, data: { status: post.status } });
}

// Refresh only expired, unused sample slots. Completed rescues, issued codes,
// uploaded evidence and any work with another account are never rewound.
export async function refreshDemoWindows(tx: Prisma.TransactionClient, donations: Sample[], requests: Request[], ngoId: string, now: Date) {
  let refreshed = 0;
  const start = new Date(now.getTime() - 30 * 60_000);
  const deadline = new Date(start.getTime() + 4 * 3_600_000);
  for (const donation of donations) {
    if (Math.min(donation.safePickupDeadline.getTime(), donation.windowEnd.getTime()) > now.getTime()) continue;
    const available = donation.id === "don_showcase_avail_1" || donation.id === "don_showcase_active_1";
    const dispatch = donation.id === "don_showcase_dispatch_1";
    if (!available && !dispatch) continue;
    if (donation.photos.length) continue;
    const status = available ? "AVAILABLE" : "RESERVED";
    if (donation.status !== status && donation.status !== "EXPIRED") continue;
    if (available) {
      if (donation.claims.length) continue;
    } else {
      if (donation.claims.length !== 1) continue;
      const claim = donation.claims[0];
      if (claim.id !== "clm_don_showcase_dispatch_1" || claim.ngoProfileId !== ngoId || claim.volunteerProfileId !== null || claim.foodRequestId ||
        (claim.status !== status && claim.status !== "EXPIRED") || claim.routeStage !== "assigned" ||
        claim.pickedUpAt || claim.deliveredAt || claim.distributedAt || claim.challenges.length || claim.photos.length || claim.incidentReports.length) continue;
      await tx.claim.update({ where: { id: claim.id }, data: { status: "RESERVED", reservedAt: start, assignedAt: null, updatedAt: now } });
    }
    const prepTime = new Date(start.getTime() - 10 * 60_000);
    const fixPublished = dispatch && donation.publishedAt && donation.publishedAt.getTime() > start.getTime() ? { publishedAt: prepTime } : {};
    await tx.donation.update({ where: { id: donation.id }, data: { status, preparationTime: prepTime, safePickupDeadline: deadline, windowStart: start, windowEnd: deadline, safetyDeclaredAt: start, ...fixPublished, updatedAt: now } });
    refreshed++;
  }
  for (const request of requests) {
    if (!request.claims.length && ["FINDING_MATCH", "EXPIRED"].includes(request.status) && request.neededBy <= now) {
      await tx.foodRequest.update({ where: { id: request.id }, data: { status: "FINDING_MATCH", neededBy: new Date(now.getTime()+24*3_600_000) } });
    }
  }
  return refreshed;
}
