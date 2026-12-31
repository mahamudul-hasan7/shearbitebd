import { selfPickup } from "@/lib/db/self-pickup";
import { notifyRescue } from "@/lib/db/rescue-outreach";
import { teamActor } from "@/lib/db/team";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { UserRole } from "@/lib/constants/roles";
import { ApiError, apiError, object, requireAuth, textField } from "@/lib/api";
import { claimDto, claimVisibility, donationDto, donationInclude, expireOpenDonations, reserveDonation } from "@/lib/db/rescue";
import { legacyDeliveryAddress, requestAddress, savedDeliveryAddress } from "@/lib/db/locations";
import { refreshRequestProgress } from "@/lib/db/request-progress";
import { emitRescueEvent } from "@/lib/realtime/rescue-events";
import { fireAndForgetPush } from "@/lib/push/web-push";

const include = { donation: { include: donationInclude }, ngo: { include: { user: { include: { addresses: true } } } }, volunteer: { include: { user: true } }, foodRequest: true, deliveryReceipt: { select: { id: true, distributionBlocked: true } }, distributionRecord: { select: { id: true } } } as const;

export async function GET(request: Request) {
  try {
    const { user } = await requireAuth();
    await expireOpenDonations();
    const params = new URL(request.url).searchParams;
    const id = params.get("id");
    const rows = await prisma.claim.findMany({ where: { AND: [claimVisibility(user), ...(id ? [{ id }] : []), ...(params.get("donationId") ? [{ donationId: params.get("donationId")! }] : [])] }, include, orderBy: { updatedAt: "desc" }, take: 200 });
    if (id) {
      const row = rows[0];
      if (!row) throw new ApiError(404, "Claim not found for your account.");
      const destinationVisible = user.role !== "VOLUNTEER" || !["CANCELLED", "EXPIRED"].includes(row.status);
      const details = {
        receiptRecorded: Boolean(row.deliveryReceipt),
        distributionBlocked: Boolean(row.deliveryReceipt?.distributionBlocked),
        distributionRecorded: Boolean(row.distributionRecord),
        claim: { ...claimDto(row), dispatchRestartedAt: row.dispatchRestartedAt ?? undefined },
        donation: donationDto(row.donation, user),
        donorOrganization: row.donation.donor.organizationName || row.donation.donor.user.displayName,
        donorVerified: row.donation.donor.verificationStatus === "VERIFIED",
        receiverNgo: { verified: row.ngo.verificationStatus === "VERIFIED", avatarUrl: row.ngo.user.avatarUrl?.startsWith("/api/photos/") ? row.ngo.user.avatarUrl : undefined, id: row.ngo.id, name: row.ngo.organizationName, rating: row.ngo.rating, completedRescues: row.ngo.completedRescues, serviceAreas: row.ngo.serviceAreas, contactName: row.ngo.user.displayName, contactPhone: row.ngo.publicPhone },
        volunteer: row.volunteer ? { id: row.volunteer.id, displayName: row.volunteer.user.displayName, phone: row.volunteer.user.phone, verificationStatus: row.volunteer.verificationStatus, transportMethod: row.volunteer.transportMethod, completedRescues: row.volunteer.completedRescues } : undefined,
        deliveryAddress: destinationVisible ? savedDeliveryAddress(row.deliveryAddressSnapshot) || (row.foodRequest ? requestAddress(row.foodRequest) : legacyDeliveryAddress(row.ngo.user.addresses)) : undefined,
      };
      return NextResponse.json({ claim: claimDto(row), details });
    }
    return NextResponse.json({ success: true, count: rows.length, claims: rows.map(row => ({
      ...claimDto(row),
      ...(user.role === UserRole.NGO && {
        donorOrganization: row.donation.donor.organizationName || row.donation.donor.user.displayName,
        receiptRecorded: Boolean(row.deliveryReceipt),
        distributionBlocked: Boolean(row.deliveryReceipt?.distributionBlocked),
        distributionRecorded: Boolean(row.distributionRecord),
      }),
    })) });
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request) {
  try {
    const { user } = await requireAuth(UserRole.NGO);
    const body = object(await request.json());
    const actor = await teamActor(user, body.teamId, "COORDINATOR");
    const id = await reserveDonation(textField(body.donationId, "donationId", 160), actor, textField(body.foodRequestId, "foodRequestId", 160, true) || undefined, body.allergenReviewAcknowledged === true);
    const row = await prisma.claim.findUniqueOrThrow({ where: { id }, include: { ngo: { include: { user: true } }, volunteer: { include: { user: true } }, donation: { include: { donor: true } } } });
    await notifyRescue(row.donationId);
    emitRescueEvent("claim.created", `${row.ngo.organizationName} claimed a food batch`);
    fireAndForgetPush([row.donation.donor.userId], {
      title: "খাবার ক্লেইম করা হয়েছে!",
      body: `${row.ngo.organizationName} আপনার “${row.donation.title}” ক্লেইম করেছে।`,
      url: `/donor/donations/${row.donationId}`,
      tag: `claim-${row.id}`,
    });
    return NextResponse.json({ success: true, claim: claimDto(row) }, { status: 201 });
  } catch (error) { return apiError(error); }
}

export async function PATCH(request: Request) {
  try {
    const { user } = await requireAuth(UserRole.NGO);
    const body = object(await request.json());
    if (body.action === "selfPickup" || body.action === "confirmArrival") {
      const claimId = textField(body.id, "id", 160);
      const result = await selfPickup(claimId, user, body.action === "confirmArrival");
      emitRescueEvent("claim.created", "NGO collection updated", { claimId });
      return NextResponse.json(result);
    }
    if (body.status !== "CANCELLED") throw new ApiError(422, "Pickup and delivery require their dedicated verification workflow.");
    const id = textField(body.id, "id", 160);
    const existing = await prisma.claim.findFirst({ where: { id, ngoProfileId: user.ngoProfileId } });
    if (!existing) throw new ApiError(404, "Claim not found for your account.");
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM donations WHERE id = ${existing.donationId} FOR UPDATE`;
      const claim = await tx.claim.findUniqueOrThrow({
        where: { id },
        include: { donation: { include: { donor: true } }, ngo: true, volunteer: true },
      });
      if (!["RESERVED", "ASSIGNED"].includes(claim.status) || claim.donation.status !== claim.status) throw new ApiError(409, "This claim can no longer be released.");
      const now = new Date();
      await tx.claim.update({ where: { id }, data: { status: "CANCELLED" } });
      await tx.handoverChallenge.updateMany({ where: { claimId: id, consumedAt: null }, data: { expiresAt: now } });
      const stillOpen = claim.donation.safePickupDeadline.getTime() > now.getTime() && claim.donation.windowEnd.getTime() > now.getTime();
      await tx.donation.update({ where: { id: claim.donation.id }, data: { status: stillOpen ? "AVAILABLE" : "EXPIRED" } });
      const notifyIds = [claim.donation.donor.userId, ...(claim.volunteer ? [claim.volunteer.userId] : [])];
      await tx.notification.createMany({
        data: notifyIds.map((userId) => ({
          userId,
          type: "CLAIM",
          title: "Claim cancelled by NGO",
          message: `${claim.ngo.organizationName} released ${claim.donation.title}.`,
          href: userId === claim.donation.donor.userId ? `/donor/donations/${claim.donationId}` : "/volunteer/dashboard",
        })),
      });
      if (claim.foodRequestId) await refreshRequestProgress(tx, claim.foodRequestId);
    });
    const row = await prisma.claim.findUniqueOrThrow({ where: { id }, include: { ngo: { include: { user: true } }, volunteer: { include: { user: true } }, donation: { include: { donor: true } } } });
    await notifyRescue(row.donationId);
    emitRescueEvent("claim.cancelled", `${row.ngo.organizationName} released ${row.donation.title}`);
    fireAndForgetPush(
      [row.donation.donor.userId, ...(row.volunteer ? [row.volunteer.userId] : [])],
      {
        title: "ক্লেইম বাতিল করা হয়েছে",
        body: `${row.ngo.organizationName} “${row.donation.title}” ছেড়ে দিয়েছে।`,
        url: `/donor/donations/${row.donationId}`,
        tag: `claim-cancel-${row.id}`,
      },
    );
    return NextResponse.json({ claim: claimDto(row) });
  } catch (error) { return apiError(error); }
}
