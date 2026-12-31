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
      const [donations, recordsWithNgo] = await Promise.all([
        prisma.donation.findMany({
          where: {
            donorProfileId: user.donorProfileId,
            status: { not: "DRAFT" },
            // Discarded drafts were never published. Older imports may lack publishedAt.
            NOT: { status: "CANCELLED", publishedAt: null },
          },
          select: { id: true, status: true, category: true },
        }),
        prisma.impactRecord.findMany({
          where: { donorProfileId: user.donorProfileId },
          orderBy: { recordedAt: "desc" },
          include: {
            claim: { select: { donationId: true } },
            ngo: { select: { id: true, organizationName: true, serviceAreas: true, user: { select: { displayName: true } } } },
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
      const categoryMap = new Map<string, { category: string; meals: number; batches: number }>();
      const categories = new Map(donations.map(d => [d.id, d.category]));
      const records = recordsWithNgo.map(({ ngo, claim, ...record }) => {
        const category = claim && categories.get(claim.donationId);
        if (category) {
          const entry = categoryMap.get(category) ?? { category, meals: 0, batches: 0 };
          entry.meals += record.mealsRescued;
          entry.batches++;
          categoryMap.set(category, entry);
        }
        if (!ngo) return record;
        const key = ngo.id;
        const meals = record.mealsRescued;
        const timestamp = record.recordedAt.toISOString();
        const existing = ngoMap.get(key) ?? {
          id: key,
          name: ngo.organizationName || ngo.user.displayName,
          serviceAreas: ngo.serviceAreas,
          completedRescues: 0,
          mealsSupported: 0,
          lastSupportedAt: timestamp,
        };
        existing.completedRescues += 1;
        existing.mealsSupported += meals;
        if (timestamp > existing.lastSupportedAt) existing.lastSupportedAt = timestamp;
        ngoMap.set(key, existing);
        return record;
      });

      const trendMap = new Map<string, { label: string; meals: number; beneficiaries: number }>();
      for (const record of records.toReversed()) {
        const label = formatDhakaDay(record.recordedAt);
        const entry = trendMap.get(label) || { label, meals: 0, beneficiaries: 0 };
        entry.meals += record.mealsRescued;
        entry.beneficiaries += record.beneficiariesServed;
        trendMap.set(label, entry);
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

    const period = new URL(request.url).searchParams.get("period") || "ALL";
    if (!["ALL", "WEEK", "MONTH", "YEAR"].includes(period)) throw new ApiError(422, "Choose a valid impact period.");
    const days = period === "WEEK" ? 7 : period === "YEAR" ? 365 : 30;
    const periodStart = period === "ALL" ? null : new Date(Date.now() - days * 86_400_000);
    // The daily planning figure covers whole batches reserved today, even
    // after distribution. Do not rely on the 200 most recent claims.
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Dhaka" }).format(new Date());
    const start = new Date(today + "T00:00:00+06:00");
    const [reserved, recordsWithClaim] = await Promise.all([
      period === "ALL"
        ? prisma.donation.aggregate({
            where: {
              claims: {
                some: {
                  ngoProfileId: user.ngoProfileId,
                  status: { notIn: ["CANCELLED", "EXPIRED"] },
                  reservedAt: { gte: start, lt: new Date(start.getTime() + 86_400_000) },
                },
              },
            },
            _sum: { estimatedMeals: true },
          })
        : null,
      prisma.impactRecord.findMany({
        where: {
          ngoProfileId: user.ngoProfileId,
          ...(periodStart ? { recordedAt: { gte: periodStart } } : {}),
        },
        include: {
          claim: {
            select: {
              deliveryAddressSnapshot: true,
              donation: { select: { approximateArea: true } },
              distributionRecord: {
                select: {
                  addressSnapshot: true,
                },
              },
            },
          },
        },
        orderBy: { recordedAt: "desc" },
      }),
    ]);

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
      const distArea = readSnapshotArea(claim?.distributionRecord?.addressSnapshot);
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
      ...(reserved && { mealsClaimedToday: reserved._sum.estimatedMeals ?? 0 }),
      mealsDistributed: recentRecords.reduce((n, r) => n + r.mealsRescued, 0),
      beneficiariesServed: recentRecords.reduce((n, r) => n + r.beneficiariesServed, 0),
      foodWeightKg: recentRecords.reduce((n, r) => n + r.foodWeightKg, 0),
      completedRescues: recentRecords.length,
      recentRecords,
      period,
      periodStart: periodStart?.toISOString() ?? null,
      estimatedCo2PreventedKg: recentRecords.reduce((n, r) => n + r.estimatedCo2PreventedKg, 0),
      estimatedWaterSavedLitres: recentRecords.reduce((n, r) => n + (r.estimatedWaterSavedLitres || 0), 0),
      trend: [...trend.values()],
      topAreas,
    });
  } catch (error) {
    return apiError(error);
  }
}
