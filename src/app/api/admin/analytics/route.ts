import { NextResponse } from "next/server";
import { apiError, requireAuth } from "@/lib/api";
import { UserRole } from "@/lib/constants/roles";
import { getExpirySchedulerStatus } from "@/lib/realtime/expiry-scheduler";
import { prisma } from "@/lib/prisma";

function dhakaHour(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hourStr = parts.find((p) => p.type === "hour")?.value ?? "0";
  const parsed = Number(hourStr);
  return Number.isInteger(parsed) ? parsed % 24 : 0;
}

function dhakaMonthKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${y}-${m}`;
}

export async function GET(request: Request) {
  try {
    await requireAuth(UserRole.ADMIN);

    const days = Number(new URL(request.url).searchParams.get("days"));
    const now = new Date();
    const day = 86_400_000,
      dhakaOffset = 6 * 3_600_000;
    const today = Math.floor((now.getTime() + dhakaOffset) / day) * day - dhakaOffset;
    const start = [7, 30, 90].includes(days) ? today - (days - 1) * day : undefined;
    const bucketDays = days === 90 ? 10 : days === 30 ? 3 : 1;
    const trend = Array.from({ length: start === undefined ? 0 : days / bucketDays }, (_, i) => ({
      start: new Date((start ?? today) + i * day * bucketDays).toISOString(),
      donations: 0,
      distributed: 0,
    }));
    const donations = await prisma.donation.findMany({
      where: {
        status: { not: "DRAFT" },
        ...(start !== undefined ? { createdAt: { gte: new Date(start), lte: now } } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        status: true,
        approximateArea: true,
        estimatedMeals: true,
        createdAt: true,
        publishedAt: true,
        claims: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            status: true,
            reservedAt: true,
            assignedAt: true,
            pickedUpAt: true,
            deliveredAt: true,
            distributedAt: true,
            distributionRecord: { select: { mealsDistributed: true, beneficiariesServed: true } },
            impactRecord: { select: { estimatedCo2PreventedKg: true } },
          },
        },
      },
      take: 2001,
    });

    const truncated = donations.length > 2000;
    if (truncated) donations.pop();
    const monthKeys: string[] = [];
    const localDate = new Date(now.getTime() + dhakaOffset);
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(localDate.getUTCFullYear(), localDate.getUTCMonth() - i, 15));
      monthKeys.push(dhakaMonthKey(d));
    }

    const areaMap = new Map<
      string,
      { area: string; donations: number; distributed: number; expired: number; mealsRescued: number }
    >();
    const hourBuckets = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      donations: 0,
      meals: 0,
    }));
    const monthMap = new Map<
      string,
      { month: string; donations: number; distributed: number; expired: number; mealsRescued: number }
    >(
      monthKeys.map((month) => [
        month,
        { month, donations: 0, distributed: 0, expired: 0, mealsRescued: 0 },
      ]),
    );

    let totalDistributed = 0;
    let totalExpired = 0;
    let totalMealsRescued = 0;
    let totalBeneficiaries = 0;
    let totalCo2Kg = 0;
    const stageSums = { reservation: 0, assignment: 0, pickup: 0, delivery: 0 };
    const stageCounts = { reservation: 0, assignment: 0, pickup: 0, delivery: 0 };
    const addStage = (key: keyof typeof stageSums, from?: Date | null, to?: Date | null) => {
      if (!from || !to) return;
      const mins = (to.getTime() - from.getTime()) / 60_000;
      if (Number.isFinite(mins) && mins >= 0 && mins <= 1440) {
        stageSums[key] += mins;
        stageCounts[key] += 1;
      }
    };

    for (const d of donations) {
      if (start !== undefined) {
        const bucket = trend[Math.floor((d.createdAt.getTime() - start) / (day * bucketDays))];
        bucket.donations++;
        if (d.status === "DISTRIBUTED" && d.claims.length) bucket.distributed++;
      }
      const areaName = (d.approximateArea || "Dhaka").trim() || "Dhaka";
      const areaRow = areaMap.get(areaName) ?? {
        area: areaName,
        donations: 0,
        distributed: 0,
        expired: 0,
        mealsRescued: 0,
      };
      areaRow.donations += 1;

      const hr = dhakaHour(d.createdAt);
      hourBuckets[hr].donations += 1;
      hourBuckets[hr].meals += d.estimatedMeals;

      const mKey = dhakaMonthKey(d.createdAt);
      const monthRow = monthMap.get(mKey);
      if (monthRow) monthRow.donations += 1;

      const latestClaim = d.claims[0];
      if (latestClaim) {
        addStage("reservation", d.publishedAt ?? d.createdAt, latestClaim.reservedAt);
        addStage("assignment", latestClaim.reservedAt, latestClaim.assignedAt);
        addStage("pickup", latestClaim.assignedAt, latestClaim.pickedUpAt);
        addStage("delivery", latestClaim.pickedUpAt, latestClaim.deliveredAt);
      }
      const distClaim = latestClaim?.status === "DISTRIBUTED" ? latestClaim : undefined;
      if (d.status === "DISTRIBUTED" && distClaim) {
        const meals = distClaim.distributionRecord?.mealsDistributed ?? d.estimatedMeals;
        const people = distClaim.distributionRecord?.beneficiariesServed ?? meals;
        const co2 = distClaim.impactRecord?.estimatedCo2PreventedKg ?? meals * 1.25;
        totalDistributed += 1;
        totalMealsRescued += meals;
        totalBeneficiaries += people;
        totalCo2Kg += co2;
        areaRow.distributed += 1;
        areaRow.mealsRescued += meals;
        if (monthRow) {
          monthRow.distributed += 1;
          monthRow.mealsRescued += meals;
        }
      } else if (d.status === "EXPIRED") {
        totalExpired += 1;
        areaRow.expired += 1;
        if (monthRow) monthRow.expired += 1;
      }

      areaMap.set(areaName, areaRow);
    }

    const totalDonations = donations.length;
    const closedCount = totalDistributed + totalExpired;
    const rescueRatePct = closedCount > 0 ? Math.round((totalDistributed / closedCount) * 100) : 0;

    const areaHotspots = [...areaMap.values()]
      .sort((a, b) => b.donations - a.donations || b.mealsRescued - a.mealsRescued)
      .slice(0, 8);

    return NextResponse.json(
      {
        summary: {
          totalDonations,
          totalDistributed,
          totalExpired,
          totalMealsRescued,
          totalBeneficiaries,
          estimatedCo2PreventedKg: Number(totalCo2Kg.toFixed(1)),
          rescueRatePct,
        },
        trend,
        truncated,
        avgStageMinutes: {
          reservation: stageCounts.reservation ? Math.round(stageSums.reservation / stageCounts.reservation) : null,
          assignment: stageCounts.assignment ? Math.round(stageSums.assignment / stageCounts.assignment) : null,
          pickup: stageCounts.pickup ? Math.round(stageSums.pickup / stageCounts.pickup) : null,
          delivery: stageCounts.delivery ? Math.round(stageSums.delivery / stageCounts.delivery) : null,
        },
        areaHotspots,
        peakHours: hourBuckets,
        monthlyTrend: monthKeys.map((k) => monthMap.get(k)!),
        scheduler: getExpirySchedulerStatus(),
        generatedAt: now.toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiError(error);
  }
}
