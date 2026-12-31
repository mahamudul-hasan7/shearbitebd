import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { coordinates } from "@/lib/locations";
import { pickupUrgency } from "@/lib/selectors/donation-selectors";
import { inReach, recoveryPlan } from "@/lib/rescue-recovery";
import { fireAndForgetPush } from "@/lib/push/web-push";
import { activeVolunteerMission } from "./rescue-access";

const active = { isActive: true, deletedAt: null };
const base = {
  select: {
    addresses: {
      orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
      take: 1,
      select: { latitude: true, longitude: true },
    },
  },
} satisfies Prisma.UserDefaultArgs;

// The same lock serializes outreach with claim, release, assignment and expiry.
// One invitation per recipient per search, even with overlapping server instances.
async function collectAlerts(
  tx: Prisma.TransactionClient,
  id: string,
  now: Date,
) {
  await tx.$queryRaw`SELECT id FROM donations WHERE id = ${id} FOR UPDATE`;
  const food = await tx.donation.findFirst({
    where: {
      id,
      status: { in: ["AVAILABLE", "RESERVED"] },
      donor: { user: active, verificationStatus: "VERIFIED" },
    },
    include: {
      donor: { select: { userId: true } },
      claims: {
        orderBy: { reservedAt: "desc" },
        take: 1,
        include: { ngo: { select: { userId: true } } },
      },
    },
  });
  if (!food) return [];
  const last = food.claims[0];
  const claim = food.status === "RESERVED" ? last : undefined;
  if (
    food.status === "RESERVED" &&
    (!claim ||
      claim.status !== "RESERVED" ||
      claim.volunteerProfileId ||
      claim.selfPickupById)
  )
    return [];
  const started =
    claim?.dispatchRestartedAt ??
    claim?.reservedAt ??
    food.publishedAt ??
    food.createdAt;
  const cutoff = Math.min(+food.safePickupDeadline, +food.windowEnd);
  const urgency = pickupUrgency(cutoff, +now);
  if (!urgency) return [];
  const plan = recoveryPlan(
    started,
    new Date(cutoff),
    now,
    urgency.priority,
  );
  if (!plan.open) return [];
  if (food.priority !== plan.priority)
    await tx.donation.update({
      where: { id },
      data: { priority: plan.priority },
    });
  const point = coordinates(food.pickupLatitude, food.pickupLongitude);
  const targets: Prisma.NotificationCreateManyInput[] = [];
  const cycle = [
    id,
    food.status,
    last?.id,
    claim?.dispatchRestartedAt?.getTime(),
  ].join("/");
  const add = (
    userId: string,
    href: string,
    title: string,
    type: Prisma.NotificationCreateManyInput["type"],
  ) => {
    targets.push({
      userId,
      href,
      type,
      priority: plan.priority,
      title,
      message: [food.title, food.approximateArea].join(" · "),
      outreachKey: cycle + "/" + userId,
    });
  };
  if (claim) {
    const riders = await tx.volunteerProfile.findMany({
      where: {
        user: active,
        verificationStatus: "VERIFIED",
        isOnDuty: true,
        claims: { none: activeVolunteerMission },
      },
      select: {
        userId: true,
        serviceAreas: true,
        address: { select: { latitude: true, longitude: true } },
        user: base,
      },
    });
    for (const rider of riders) {
      const address = rider.address ?? rider.user.addresses[0];
      if (
        inReach(
          point,
          coordinates(address?.latitude, address?.longitude),
          food.approximateArea,
          rider.serviceAreas,
          plan.riderRadius,
        )
      )
        add(
          rider.userId,
          "/volunteer/dispatches",
          "Pickup available nearby",
          "VOLUNTEER",
        );
    }
  } else {
    const ngos = await tx.nGOProfile.findMany({
      where: {
        user: active,
        verificationStatus: "VERIFIED",
        acceptedFoodCategories: { has: food.category },
        id: { not: last?.ngoProfileId },
      },
      select: { id: true, userId: true, serviceAreas: true, user: base },
    });
    for (const ngo of ngos) {
      const address = ngo.user.addresses[0];
      if (
        food.preferredNgoProfileId === ngo.id ||
        inReach(
          point,
          coordinates(address?.latitude, address?.longitude),
          food.approximateArea,
          ngo.serviceAreas,
          plan.ngoRadius,
        )
      )
        add(
          ngo.userId,
          "/ngo/donations/" + id,
          "Food available for collection",
          "NEARBY_DONATION",
        );
    }
  }
  if (claim ? plan.dispatchAlert : plan.unclaimedAlert) {
    const title = claim ? "Still looking for a rider" : "Waiting for an NGO";
    if (claim) add(claim.ngo.userId, "/ngo/claims/" + claim.id, title, "CLAIM");
    // The existing expiry warning already reaches the donor in the last 30 minutes.
    else if (
      Math.min(+food.windowEnd, +food.safePickupDeadline) - Number(now) >
      1800000
    )
      add(food.donor.userId, "/donor/donations/" + id, title, "CLAIM");
    const admins = await tx.user.findMany({
      where: { ...active, role: "ADMIN" },
      select: { id: true },
    });
    for (const admin of admins)
      add(admin.id, "/admin/rescues", title, "URGENT");
  }
  if (!targets.length) return [];
  return tx.notification.createManyAndReturn({
    data: targets,
    skipDuplicates: true,
    select: { userId: true, title: true, message: true, href: true, id: true },
  });
}

export async function notifyRescue(id: string, now = new Date()) {
  try {
    const sent = await prisma.$transaction((tx) => collectAlerts(tx, id, now));
    for (const alert of sent)
      fireAndForgetPush([alert.userId], {
        title: alert.title,
        body: alert.message,
        url: alert.href!,
        tag: "outreach-" + alert.id,
      });
  } catch (error) {
    // The underlying rescue already committed. Retry on the next sweep.
    console.error("Rescue outreach deferred", id, error);
  }
}

export async function expandSearches(now: Date) {
  const pending = await prisma.donation.findMany({
    where: {
      status: { in: ["AVAILABLE", "RESERVED"] },
      safePickupDeadline: { gt: now },
      windowEnd: { gt: now },
    },
    select: { id: true },
    orderBy: { windowEnd: "asc" },
  });
  for (const item of pending) await notifyRescue(item.id, now);
}
