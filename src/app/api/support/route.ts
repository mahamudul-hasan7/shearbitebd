import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { ApiError, apiError, object, requireAuth, textField } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { emitRescueEvent } from "@/lib/realtime/rescue-events";

const SUPPORT_CATEGORIES = ["ACCOUNT", "RESCUE", "VERIFICATION", "TECHNICAL", "OTHER"] as const;

export async function GET() {
  try {
    const { user } = await requireAuth();
    const tickets = await prisma.notification.findMany({
      where: {
        userId: user.id,
        type: "SYSTEM",
        title: { startsWith: "Support ticket " },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        title: true,
        message: true,
        createdAt: true,
      },
    });
    return NextResponse.json({ tickets });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user } = await requireAuth();
    const body = object(await request.json());
    const rawCategory = textField(body.category, "category", 40);
    if (!(SUPPORT_CATEGORIES as readonly string[]).includes(rawCategory)) {
      throw new ApiError(422, "Select a valid support category.");
    }
    const subject = textField(body.subject, "subject", 120);
    if (subject.length < 4) {
      throw new ApiError(422, "Enter a subject of at least 4 characters.");
    }
    const message = textField(body.message, "details", 1500);
    if (message.length < 10) {
      throw new ApiError(422, "Describe your question in at least 10 characters.");
    }
    const referenceId = textField(body.referenceId, "referenceId", 120, true);
    const ticketId = `SUP-${randomUUID().slice(0, 8).toUpperCase()}`;

    const createdAt = await prisma.$transaction(async (tx) => {
      const admins = await tx.user.findMany({
        where: { role: "ADMIN", isActive: true, deletedAt: null },
        select: { id: true },
      });

      const refNote = referenceId ? ` [Ref: ${referenceId}]` : "";
      if (admins.length > 0) {
        await tx.notification.createMany({
          data: admins.map((admin) => ({
            userId: admin.id,
            type: "SYSTEM",
            priority: "HIGH",
            title: `Support request ${ticketId} (${rawCategory})`,
            message: `${user.displayName} (${user.role}, ${user.email}): ${subject} — ${message}${refNote}`,
            href: "/admin/users",
          })),
        });
      }

      const ownHref =
        user.role === "NGO"
          ? "/ngo/support"
          : user.role === "DONOR"
            ? "/donor/support"
            : "/volunteer/notifications";
      const receipt = await tx.notification.create({
        data: {
          userId: user.id,
          type: "SYSTEM",
          priority: "MEDIUM",
          title: `Support ticket ${ticketId}: ${subject}`,
          message: `${rawCategory}: ${message}${refNote}`,
          href: ownHref,
        },
        select: { createdAt: true },
      });
      return receipt.createdAt.toISOString();
    });

    emitRescueEvent("support.created", `Support ticket ${ticketId} from ${user.displayName}`);
    return NextResponse.json({ ticketId, createdAt }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
