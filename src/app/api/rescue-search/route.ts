import { NextResponse } from "next/server";
import { apiError, requireAuth } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { claimVisibility, REPORTABLE_CLAIM_STATUSES } from "@/lib/db/rescue-access";
import { ROUTES } from "@/lib/routes";

export async function GET(request: Request) {
  try {
    const { user } = await requireAuth();
    const params = new URL(request.url).searchParams;
    const q = (params.get("q") || "").trim().replace(/^#?(?:mission-)?/i, "").slice(0, 100);
    const report = params.get("report") === "1";
    const contains = { contains: q, mode: "insensitive" as const };
    const options = { orderBy: { updatedAt: "desc" as const }, take: 5 };
    const reply = (items: {id:string; title:string; href:string}[]) =>
      NextResponse.json(items, { headers: { "Cache-Control": "private, no-store" } });
    if ((!report && q.length < 2) || user.role === "ADMIN") return reply([]);
    if (!report && user.role === "DONOR" && user.donorProfileId) {
      const rows = await prisma.donation.findMany({
        ...options, where: { donorProfileId: user.donorProfileId, status: { not: "DRAFT" },
          OR: [{ id: contains }, { title: contains }] },
        select: { id: true, title: true },
      });
      return reply(rows.map(row => ({ ...row, href: ROUTES.donor.donation(row.id) })));
    }
    const rows = await prisma.claim.findMany({
      ...options, where: { AND: [claimVisibility(user), report
        ? { status: { in: [...REPORTABLE_CLAIM_STATUSES] } }
        : { OR: [{ id: contains }, { donationId: contains }, { donation: { title: contains } }] }] },
      select: { id: true, donationId: true, donation: { select: { title: true } } },
    });
    return reply(rows.map(({id, donationId, donation}) => ({
      id, title: donation.title,
      href: user.role === "DONOR" ? ROUTES.donor.reportIssue(donationId, id)
        : user.role === "NGO" ? (report ? ROUTES.ngo.reportIssue(id) : ROUTES.ngo.claim(id))
        : (report ? ROUTES.volunteer.reportIssue("mission-" + id) : ROUTES.volunteer.mission("mission-" + id)),
    })));
  } catch (error) { return apiError(error); }
}
