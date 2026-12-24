import { ApiError } from "@/lib/api";
import type { AuthAccount } from "./accounts";
import { withClaimLock } from "./handover";

export async function selfPickup(
  id: string,
  user: AuthAccount,
  arrival: boolean,
) {
  return withClaimLock(id, user, async (tx, claim) => {
    const { donation, ngo } = claim;
    if (
      user.role !== "NGO" ||
      ngo.userId !== user.id ||
      ngo.verificationStatus !== "VERIFIED"
    )
      throw new ApiError(
        403,
        "Only the verified receiving NGO can collect this food.",
      );
    const now = new Date();
    const expected = arrival ? "PICKED_UP" : "RESERVED";
    if (
      claim.volunteerProfileId ||
      claim.status !== expected ||
      donation.status !== expected ||
      donation.safePickupDeadline <= now ||
      (!arrival && donation.windowEnd <= now)
    )
      throw new ApiError(
        409,
        "This collection is no longer available. Refresh the claim.",
      );
    if (arrival) {
      const proof = await tx.handoverChallenge.findUnique({
        where: { claimId_kind: { claimId: id, kind: "PICKUP" } },
      });
      if (claim.selfPickupById !== user.id || !proof?.consumedAt)
        throw new ApiError(409, "Verify the donor handover first.");
    }
    const status = arrival ? "DELIVERED" : "ASSIGNED";
    await tx.claim.update({
      where: { id },
      data: arrival
        ? { status, deliveredAt: now, routeStage: "completed" }
        : {
            status,
            assignedAt: now,
            selfPickupById: user.id,
            routeStage: "assigned",
          },
    });
    await tx.donation.update({ where: { id: donation.id }, data: { status } });
    await tx.notification.create({
      data: {
        userId: donation.donor.userId,
        type: arrival ? "DELIVERY" : "PICKUP",
        title: arrival
          ? "Food arrived at the NGO"
          : "NGO self-pickup confirmed",
        message: ngo.organizationName + " · " + donation.title,
        href: "/donor/donations/" + donation.id,
      },
    });
    return { status };
  });
}
