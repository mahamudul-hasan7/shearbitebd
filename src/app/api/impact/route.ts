import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, ApiError, requireAuth } from "@/lib/api";
import { expireOpenDonations } from "@/lib/db/rescue";

function formatDhakaDay(date: Date) {
  return new Intl.DateTimeFormat("en-BD", {
    timeZone: "Asia/Dhaka",
    month: "short",
    day: "numeric",
  }).format(date);
}

function readSnapshotArea(snapshot: unknown): string | undefined {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return undefined;
  const area = (snapshot as Record<string, unknown>).area;
  return typeof area === "string" && area.trim() ? area.trim() : undefined;
}

export async function GET(request: Request) {
  try {
    const { user } = await requireAuth();
    await expireOpenDonations();

    if (user.role === "DONOR") {
      if (!user.donorProfileId) throw new ApiError(403, "A donor profile is required.");
      const [donations, records, distributedClaims] = await Promise.all([
        prisma.donation.findMany({
          where: { donorProfileId: user.donorProfileId },
          select: { id: true, status: true, category: true, estimatedMeals: true },
        }),
        prisma.impactRecord.findMany({
          where: { donorProfileId: user.donorProfileId },
          orderBy: { recordedAt: "desc" },
        }),
        prisma.claim.findMany({
          where: {
            donation: { donorProfileId: user.donorProfileId },
            status: { in: ["DELIVERED", "DISTRIBUTED"] },
          },
          select: {
            ngoProfileId: true,
            distributedAt: true,
            updatedAt: true,
            donation: { select: { estimatedMeals: true } },
            distributionRecord: { select: { mealsDistributed: true, distributedAt: true } },
            ngo: {
              select: {
                id: true,
                organizationName: true,
                serviceAreas: true,
                user: { select: { displayName: true } },
              },
            },
          },
        }),
      ]);

      const activeCount = donations.filter((d) =>
        ["AVAILABLE", "RESERVED", "ASSIGNED", "PICKED_UP", "DELIVERED"].includes(d.status),
      ).length;
      const completedCount = donations.filter((d) => d.status === "DISTRIBUTED").length;
      const missedCount = donations.filter((d) =>
        d.status === "CANCELLED" || d.status === "EXPIRED",
      ).length;
      const outcomeTotal = completedCount + missedCount;
      const donorScore =
        donations.length === 0
          ? 0
          : outcomeTotal === 0
            ? 85
            : Math.min(100, Math.max(20, Math.round(((completedCount * 100 + activeCount * 85) / (outcomeTotal + activeCount)))));
      const donorScoreDescription =
        donations.length === 0
          ? "Post your first surplus batch to start tracking rescue reliability."
          : outcomeTotal === 0
            ? "Active rescues are in progress; completed distributions update this completion score."
            : "Calculated from completed distributions versus cancelled or expired batches (not a food safety certificate).";

      const ngoMap = new Map<
        string,
        {
          id: string;
          name: string;
          serviceAreas: string[];
          completedRescues: number;
          mealsSupported: number;
          lastSupportedAt: string;
        }
      >();
      for (const claim of distributedClaims) {
        const key = claim.ngo.id;
        const meals = claim.distributionRecord?.mealsDistributed ?? claim.donation.estimatedMeals;
        const timestamp = (claim.distributionRecord?.distributedAt ?? claim.distributedAt ?? claim.updatedAt).toISOString();
        const existing = ngoMap.get(key) ?? {
          id: key,
          name: claim.ngo.organizationName || claim.ngo.user.displayName,
          serviceAreas: claim.ngo.serviceAreas,
          completedRescues: 0,
          mealsSupported: 0,
          lastSupportedAt: timestamp,
        };
        existing.completedRescues += 1;
        existing.mealsSupported += meals;
        if (timestamp > existing.lastSupportedAt) existing.lastSupportedAt = timestamp;
        ngoMap.set(key, existing);
      }

      const trendMap = new Map<string, { label: string; meals: number; beneficiaries: number }>();
      for (const record of records.toReversed()) {
        const label = formatDhakaDay(record.recordedAt);
        const entry = trendMap.get(label) || { label, meals: 0, beneficiaries: 0 };
        entry.meals += record.mealsRescued;
        entry.beneficiaries += record.beneficiariesServed;
        trendMap.set(label, entry);
      }

      const categoryMap = new Map<string, { category: string; meals: number; batches: number }>();
      for (const donation of donations) {
        if (donation.status === "DRAFT" || donation.status === "CANCELLED") continue;
        const entry = categoryMap.get(donation.category) || { category: donation.category, meals: 0, batches: 0 };
        entry.meals += donation.estimatedMeals;
        entry.batches += 1;
        categoryMap.set(donation.category, entry);
      }

      return NextResponse.json({
        totalDonations: donations.length,
        activeDonations: activeCount,
        mealsRescued: records.reduce((n, r) => n + r.mealsRescued, 0),
        ngosHelped: new Set(records.map((r) => r.ngoProfileId).filter(Boolean)).size,
        donorScore,
        donorScoreDescription,
        recentRecords: records,
        supportedNgos: [...ngoMap.values()]
          .sort((a, b) => b.mealsSupported - a.mealsSupported || b.completedRescues - a.completedRescues)
          .slice(0, 6),
        trend: [...trendMap.values()],
        categoryBreakdown: [...categoryMap.values()].sort((a, b) => b.meals - a.meals),
      });
    }

    if (user.role !== "NGO") throw new ApiError(403, "An NGO or donor account is required.");
    if (!user.ngoProfileId) throw new ApiError(403, "An NGO profile is required.");

    const period = new URL(request.url).searchParams.get("period");
    const days = period === "WEEK" ? 7 : period === "YEAR" ? 365 : 30;
    const periodStart = new Date(Date.now() - days * 86_400_000);
    const recordsWithClaim = await prisma.impactRecord.findMany({
      where: {
        ngoProfileId: user.ngoProfileId,
        ...(period ? { recordedAt: { gte: periodStart } } : {}),
      },
      include: {
        claim: {
          select: {
            deliveryAddressSnapshot: true,
            donation: { select: { approximateArea: true } },
            distributionRecord: {
              select: {
                distributionAddress: { select: { area: true, city: true } },
              },
            },
          },
        },
      },
      orderBy: { recordedAt: "desc" },
    });

    const trend = new Map<string, { label: string; meals: number; beneficiaries: number }>();
    const areaMap = new Map<string, { area: string; distributions: number; beneficiaries: number }>();

    for (const record of recordsWithClaim.toReversed()) {
      const label = formatDhakaDay(record.recordedAt);
      const entry = trend.get(label) || { label, meals: 0, beneficiaries: 0 };
      entry.meals += record.mealsRescued;
      entry.beneficiaries += record.beneficiariesServed;
      trend.set(label, entry);
    }

    const recentRecords = recordsWithClaim.map(({ claim, ...record }) => {
      const distArea = claim?.distributionRecord?.distributionAddress?.area?.trim();
      const snapshotArea = readSnapshotArea(claim?.deliveryAddressSnapshot);
      const pickupArea = claim?.donation?.approximateArea?.trim();
      const areaName = distArea || snapshotArea || pickupArea || "Dhaka";
      const current = areaMap.get(areaName) ?? {
        area: areaName,
        distributions: 0,
        beneficiaries: 0,
      };
      current.distributions += 1;
      current.beneficiaries += record.beneficiariesServed;
      areaMap.set(areaName, current);
      return { ...record, area: areaName };
    });

    const topAreas = [...areaMap.values()]
      .sort((a, b) => b.beneficiaries - a.beneficiaries || b.distributions - a.distributions || a.area.localeCompare(b.area))
      .slice(0, 6);

    return NextResponse.json({
      mealsDistributed: recentRecords.reduce((n, r) => n + r.mealsRescued, 0),
      beneficiariesServed: recentRecords.reduce((n, r) => n + r.beneficiariesServed, 0),
      foodWeightKg: recentRecords.reduce((n, r) => n + r.foodWeightKg, 0),
      completedRescues: recentRecords.length,
      recentRecords,
      period: period || "MONTH",
      periodStart: periodStart.toISOString(),
      estimatedCo2PreventedKg: recentRecords.reduce((n, r) => n + r.estimatedCo2PreventedKg, 0),
      estimatedWaterSavedLitres: recentRecords.reduce((n, r) => n + (r.estimatedWaterSavedLitres || 0), 0),
      trend: [...trend.values()],
      topAreas,
    });
  } catch (error) {
    return apiError(error);
  }
}
