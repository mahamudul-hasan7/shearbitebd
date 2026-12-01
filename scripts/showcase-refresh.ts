import { Prisma } from "@prisma/client";
import { activeVolunteerMission } from "../src/lib/db/rescue-access";

export const showcaseInclude = { claims: { include: { incidentReports: true, photos: true, challenges: { select: { id: true } } } }, photos: true } satisfies Prisma.DonationInclude;
type Sample = Prisma.DonationGetPayload<{ include: typeof showcaseInclude }>;
type Request = Prisma.FoodRequestGetPayload<{ include: { claims: true } }>;

// Refresh only expired, unused sample slots. Completed rescues, issued codes,
// uploaded evidence and any work with another account are never rewound.
export async function refreshDemoWindows(tx: Prisma.TransactionClient, donations: Sample[], requests: Request[], owners: { ngo: string; rider: string }, now: Date) {
  let refreshed = 0;
  const start = new Date(now.getTime() - 30 * 60_000);
  const deadline = new Date(start.getTime() + 4 * 3_600_000);
  const otherMission = await tx.claim.findFirst({ where: { volunteerProfileId: owners.rider, donationId: { not: "don_showcase_active_1" }, ...activeVolunteerMission }, select: { id: true } });
  for (const donation of donations) {
    if (Math.min(donation.safePickupDeadline.getTime(), donation.windowEnd.getTime()) > now.getTime()) continue;
    const available = donation.id === "don_showcase_avail_1";
    const assigned = donation.id === "don_showcase_active_1";
    const dispatch = donation.id === "don_showcase_dispatch_1";
    if (!available && !assigned && !dispatch) continue;
    if (donation.photos.length) continue;
    const status = available ? "AVAILABLE" : assigned ? "ASSIGNED" : "RESERVED";
    if (donation.status !== status && donation.status !== "EXPIRED") continue;
    if (available) {
      if (donation.claims.length) continue;
    } else {
      if (donation.claims.length !== 1 || (assigned && otherMission)) continue;
      const claim = donation.claims[0];
      const id = assigned ? "clm_showcase_active_1" : "clm_don_showcase_dispatch_1";
      if (claim.id !== id || claim.ngoProfileId !== owners.ngo || claim.volunteerProfileId !== (assigned ? owners.rider : null) || claim.foodRequestId ||
        (claim.status !== status && claim.status !== "EXPIRED") || claim.routeStage !== (assigned ? "en_route_pickup" : "assigned") ||
        claim.pickedUpAt || claim.deliveredAt || claim.distributedAt || claim.challenges.length || claim.photos.length || claim.incidentReports.length) continue;
      await tx.claim.update({ where: { id: claim.id }, data: { status: assigned ? "ASSIGNED" : "RESERVED", reservedAt: start, assignedAt: assigned ? new Date(start.getTime()+5*60_000) : null, updatedAt: now } });
    }
    await tx.donation.update({ where: { id: donation.id }, data: { status, preparationTime: new Date(start.getTime()-10*60_000), safePickupDeadline: deadline, windowStart: start, windowEnd: deadline, publishedAt: start, safetyDeclaredAt: start, updatedAt: now } });
    refreshed++;
  }
  for (const request of requests) {
    if (!request.claims.length && ["FINDING_MATCH", "EXPIRED"].includes(request.status) && request.neededBy <= now) {
      await tx.foodRequest.update({ where: { id: request.id }, data: { status: "FINDING_MATCH", neededBy: new Date(now.getTime()+24*3_600_000) } });
    }
  }
  return refreshed;
}
