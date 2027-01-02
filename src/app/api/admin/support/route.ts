import { NextResponse } from "next/server";
import { ApiError, apiError, object, requireAuth, textField } from "@/lib/api";
import { UserRole } from "@/lib/constants/roles";
import { prisma } from "@/lib/prisma";
import { supportHref } from "@/lib/support";
import { fireAndForgetPush } from "@/lib/push/web-push";

export async function GET(request: Request) {
  try {
    await requireAuth(UserRole.ADMIN);
    const params = new URL(request.url).searchParams;
    const resolved = params.get("status") === "resolved";
    const page = Number(params.get("page") ?? 1);
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000) {
      throw new ApiError(422, "Invalid page.");
    }
    const pageSize = 10;
    const q = params.get("q")?.trim().slice(0, 100);
    const match = { contains: q, mode: "insensitive" as const };
    const where = {
      ...(q ? { OR: [{ subject: match }, { id: match }, { requester: { displayName: match } }] } : {}),
      ...(params.get("category") === "RECOVERY" ? { category: "RECOVERY" } : {}), resolvedAt: resolved ? { not: null } : null };
    const [total, tickets] = await prisma.$transaction([
      prisma.supportTicket.count({ where }),
      prisma.supportTicket.findMany({
        where, skip: (page - 1) * pageSize, take: pageSize,
        orderBy: resolved ? [{ resolvedAt: "desc" }, { id: "desc" }] : [{ createdAt: "asc" }, { id: "asc" }],
        include: { requester: { select: { displayName: true, role: true, email: true } } },
      }),
    ]);
    return NextResponse.json({ tickets: tickets.map(({requester, ...ticket})=>({...ticket, requester: { ...requester, email: ticket.category === "RECOVERY" ? requester.email : undefined }})), total, pageSize }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user } = await requireAuth(UserRole.ADMIN);
    const body = object(await request.json());
    const id = textField(body.id, "ticket ID", 120);
    const reply = textField(body.reply, "reply", 1500);
    let notifyTarget: { userId: string; href: string } | null = null;
    await prisma.$transaction(async (tx) => {
      const ticket = await tx.supportTicket.findUnique({
        where: { id },
        select: { userId: true, category: true, requester: { select: { role: true } } },
      });
      if (!ticket) throw new ApiError(404, "Support request not found.");
      if (ticket.category === "RECOVERY" && body.contacted !== true) throw new ApiError(422, "Confirm you contacted the account holder before resolving.");
      // Only one concurrent reply may resolve a pending request.
      const result = await tx.supportTicket.updateMany({
        where: { id, resolvedAt: null },
        data: { reply, resolvedAt: new Date(), resolvedById: user.id },
      });
      if (!result.count) throw new ApiError(409, "This request has already been answered. Refresh to see the reply.");
      const href = supportHref(ticket.requester.role);
      await tx.notification.create({
        data: {
          userId: ticket.userId, type: "SYSTEM", priority: "MEDIUM",
          title: `Support reply · ${id}`, message: "Your support request was answered. Open support to read the reply.",
          href,
        },
      });
      notifyTarget = { userId: ticket.userId, href };
    });
    if (notifyTarget) {
      const target = notifyTarget as { userId: string; href: string };
      fireAndForgetPush([target.userId], {
        title: "ShareBite BD সাপোর্ট রিপ্লাই",
        body: "আপনার সাপোর্ট রিকোয়েস্টের উত্তর এসেছে। দেখতে ট্যাপ করুন।",
        url: target.href,
        tag: `support-${id}`,
      });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiError(error);
  }
}
