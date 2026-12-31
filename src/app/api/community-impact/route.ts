import { prisma } from "@/lib/prisma";
import { DEMO_EMAILS, SHOWCASE_DONATION_IDS } from "@/lib/demo-data";
import { allowDemoTools } from "@/lib/auth/demo-mode";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "public, max-age=60, s-maxage=300" };

export async function GET() {
  try {
    const now = new Date();
    const realUser = { email: { notIn: [...DEMO_EMAILS] } };
    const rows = await prisma.impactRecord.findMany({
      where: {
        recordedAt: { gte: new Date(now.getTime() - 30 * 86400000), lte: now },
        donor: { user: realUser },
        ngo: { user: realUser },
        claim: {
          status: "DISTRIBUTED",
          donationId: { notIn: [...SHOWCASE_DONATION_IDS] },
          OR: [{ volunteerProfileId: null }, { volunteer: { user: realUser } }],
        },
      },
      select: {
        mealsRescued: true,
        ngoProfileId: true,
        claim: { select: { volunteerProfileId: true } },
      },
    });
    if (!rows.length && allowDemoTools()) {
      return Response.json(
        { demo: true, values: [12480, 360, 26, 84] },
        { headers },
      );
    }
    return Response.json(
      {
        demo: false,
        values: [
          rows.reduce((sum, row) => sum + row.mealsRescued, 0),
          rows.length,
          new Set(rows.map((r) => r.ngoProfileId).filter(Boolean)).size,
          new Set(rows.map((r) => r.claim?.volunteerProfileId).filter(Boolean))
            .size,
        ],
      },
      { headers },
    );
  } catch {
    return Response.json({ error: "Impact unavailable" }, { status: 503 });
  }
}
