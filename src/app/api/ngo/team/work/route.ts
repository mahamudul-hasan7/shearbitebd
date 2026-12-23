import { NextResponse } from "next/server";
import { apiError, requireAuth, textField } from "@/lib/api";
import { UserRole } from "@/lib/constants/roles";
import { membership } from "@/lib/db/team";
import { prisma } from "@/lib/prisma";
import { receivedMealCapacity } from "@/lib/meal-capacity";

export async function GET(request: Request) {
  try {
    const { user } = await requireAuth(UserRole.NGO);
    const id = textField(
      new URL(request.url).searchParams.get("id"),
      "membership",
      160,
    );
    const team = await membership(user, id);
    const now = new Date();
    const [claims, offers, addresses] = await Promise.all([
      prisma.claim.findMany({
        where: { ngoProfileId: team.ngoProfileId },
        orderBy: { reservedAt: "desc" },
        take: 100,
        select: {
          id: true,
          status: true,
          donation: {
            select: {
              title: true,
              estimatedMeals: true,
              safePickupDeadline: true,
            },
          },
          deliveryReceipt: {
            select: {
              actualQuantity: true,
              expectedQuantity: true,
              distributionBlocked: true,
            },
          },
          foodRequest: { select: { deliveryAddressId: true } },
          distributionRecord: { select: { mealsDistributed: true } },
        },
      }),
      team.role === "COORDINATOR"
        ? prisma.donation.findMany({
            where: {
              status: "AVAILABLE",
              safePickupDeadline: { gt: now },
              windowEnd: { gt: now },
              donor: { user: { isActive: true, deletedAt: null } },
              category: { in: team.ngoProfile.acceptedFoodCategories },
            },
            select: {
              id: true,
              title: true,
              estimatedMeals: true,
              allergens: true,
              storageCondition: true,
              windowEnd: true,
              safePickupDeadline: true,
              pickupAddress: { select: { area: true } },
            },
            orderBy: { windowEnd: "asc" },
            take: 100,
          })
        : [],
      team.role === "FIELD_STAFF"
        ? prisma.address.findMany({
            where: { ownerId: team.ngoProfile.userId },
            select: { id: true, label: true, area: true },
            orderBy: { isPrimary: "desc" },
          })
        : [],
    ]);
    return NextResponse.json(
      {
        offers,
        addresses,
        claims: claims.map((c) => ({
          id: c.id,
          title: c.donation.title,
          status: c.status,
          meals:
            c.distributionRecord?.mealsDistributed ?? c.donation.estimatedMeals,
          requiredAddress: c.foodRequest?.deliveryAddressId ?? null,
          capacity:
            team.role === "FIELD_STAFF" &&
            c.status === "DELIVERED" &&
            c.deliveryReceipt &&
            !c.deliveryReceipt.distributionBlocked &&
            c.donation.safePickupDeadline > now
              ? receivedMealCapacity(
                  c.donation.estimatedMeals,
                  c.deliveryReceipt.actualQuantity,
                  c.deliveryReceipt.expectedQuantity,
                )
              : 0,
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiError(error);
  }
}
