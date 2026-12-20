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

export async function GET() {
  try {
    await requireAuth(UserRole.ADMIN);

    const donations = await prisma.donation.findMany({
      where: { status: { not: "DRAFT" } },
      select: {
        id: true,
        status: true,
        approximateArea: true,
        estimatedMeals: true,
        createdAt: true,
        claims: {
          where: { status: "DISTRIBUTED" },
          take: 1,
          select: {
            distributedAt: true,
            distributionRecord: { select: { mealsDistributed: true, beneficiariesServed: true } },
            impactRecord: { select: { estimatedCo2PreventedKg: true } },
          },
        },
      },
      take: 2000,
    });

    const now = new Date();
    const monthKeys: string[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 15));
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

    for (const d of donations) {
      const areaName = (d.approximateArea || "Dhaka").trim() || "Dhaka";
      const areaRow =
        areaMap.get(areaName) ?? {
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

      const distClaim = d.claims[0];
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
    const rescueRatePct =
      closedCount > 0 ? Math.round((totalDistributed / closedCount) * 100) : 0;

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
