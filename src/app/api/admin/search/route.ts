import { NextResponse } from "next/server";
import { apiError, requireAuth } from "@/lib/api";
import { UserRole } from "@/lib/constants/roles";
import { prisma } from "@/lib/prisma";
import { ROUTES } from "@/lib/routes";

export interface AdminSearchHit {
  id: string;
  title: string;
  subtitle: string;
  meta: string;
  href: string;
}

export interface AdminSearchResults {
  users: AdminSearchHit[];
  rescues: AdminSearchHit[];
  reports: AdminSearchHit[];
  support: AdminSearchHit[];
}

export async function GET(request: Request) {
  try {
    await requireAuth(UserRole.ADMIN);
    const q = (new URL(request.url).searchParams.get("q") || "").trim().slice(0, 100);
    if (q.length < 2) {
      return NextResponse.json<AdminSearchResults>(
        { users: [], rescues: [], reports: [], support: [] },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const contains = { contains: q, mode: "insensitive" as const };
    const [users, rescues, reports, support] = await Promise.all([
      prisma.user.findMany({
        where: {
          role: { in: ["DONOR", "NGO", "VOLUNTEER"] },
          deletedAt: null,
          OR: [
            { id: { equals: q } },
            { displayName: contains },
            { email: contains },
            { phone: { contains: q } },
            { donorProfile: { organizationName: contains } },
            { ngoProfile: { organizationName: contains } },
          ],
        },
        select: {
          id: true,
          displayName: true,
          email: true,
          role: true,
          donorProfile: { select: { organizationName: true } },
          ngoProfile: { select: { organizationName: true } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 5,
      }),
      prisma.claim.findMany({
        where: {
          OR: [
            { id: { equals: q } },
            { donationId: { equals: q } },
            { donation: { title: contains } },
            { ngo: { organizationName: contains } },
            { donation: { donor: { organizationName: contains } } },
          ],
        },
        select: {
          id: true,
          status: true,
          donation: { select: { title: true } },
          ngo: { select: { organizationName: true } },
        },
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        take: 5,
      }),
      prisma.incidentReport.findMany({
        where: {
          OR: [
            { id: { equals: q } },
            { description: contains },
            { claim: { donation: { title: contains } } },
          ],
        },
        select: {
          id: true,
          type: true,
          status: true,
          claim: { select: { donation: { select: { title: true } } } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 5,
      }),
      prisma.supportTicket.findMany({
        where: {
          OR: [
            { id: { equals: q } },
            { subject: contains },
            { message: contains },
            { requester: { displayName: contains } },
            { requester: { email: contains } },
          ],
        },
        select: {
          id: true,
          subject: true,
          resolvedAt: true,
          requester: { select: { displayName: true } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 5,
      }),
    ]);

    return NextResponse.json<AdminSearchResults>(
      {
        users: users.map((u) => ({
          id: u.id,
          title: u.displayName,
          subtitle: u.donorProfile?.organizationName || u.ngoProfile?.organizationName || u.email,
          meta: u.role,
          href: `${ROUTES.admin.users}?${new URLSearchParams({ q: u.email || u.displayName })}`,
        })),
        rescues: rescues.map((r) => ({
          id: r.id,
          title: r.donation.title,
          subtitle: r.ngo.organizationName,
          meta: r.status,
          href: `${ROUTES.admin.rescues}?${new URLSearchParams({ status: "ALL", q: r.donation.title })}`,
        })),
        reports: reports.map((rep) => ({
          id: rep.id,
          title: rep.claim.donation.title,
          subtitle: rep.type,
          meta: rep.status,
          href: `${ROUTES.admin.reports}?${new URLSearchParams({ status: "ALL", q: rep.claim.donation.title })}`,
        })),
        support: support.map((t) => ({
          id: t.id,
          title: t.subject,
          subtitle: t.requester.displayName,
          meta: t.resolvedAt ? "RESOLVED" : "PENDING",
          href: `${ROUTES.admin.reports}?${new URLSearchParams({
            tab: "support",
            status: t.resolvedAt ? "resolved" : "pending",
            q: t.id,
          })}`,
        })),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return apiError(error);
  }
}
