import { randomUUID } from "node:crypto";
import { supportInbox } from "@/lib/support";
import { NextResponse } from "next/server";
import { apiError, object } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { emitRescueEvent } from "@/lib/realtime/rescue-events";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  try {
    const body = object(await request.json());
    const rawEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!rawEmail || rawEmail.length > 254 || !EMAIL_PATTERN.test(rawEmail)) {
      return NextResponse.json(
        { error: "সঠিক ইমেইল ঠিকানা দিন (যেমন: name@example.com)।" },
        { status: 422 },
      );
    }

    const user = await prisma.user.findFirst({
      where: {
        email: { equals: rawEmail, mode: "insensitive" },
        isActive: true,
        deletedAt: null,
      },
      select: { id: true },
    });

    if (user) {
      const logged = await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`;
        const open = await tx.supportTicket.findFirst({
          where: { userId: user.id, category: "RECOVERY", resolvedAt: null },
        });
        if (open) return false;
        await tx.supportTicket.create({
          data: {
            id: "REC-" + randomUUID().slice(0, 12).toUpperCase(), userId: user.id,
            category: "RECOVERY", subject: "Account recovery request",
            message: "Account access help requested from the sign-in page.",
          },
        });
        const admins = await tx.user.findMany({
          where: { role: "ADMIN", isActive: true, deletedAt: null },
          select: { id: true },
        });
        if (admins.length) await tx.notification.createMany({
          data: admins.map(admin => ({
            userId: admin.id, type: "SYSTEM", priority: "HIGH",
            title: "Account recovery request",
            message: "Review the recovery ticket and verify identity before providing assistance.",
            href: supportInbox + "&category=RECOVERY",
          })),
        });
        return true;
      });
      if (logged) emitRescueEvent("auth.recovery", "Account recovery requested");
    }

    // Generic response prevents account enumeration while logging valid requests for operators.
    return NextResponse.json({ accepted: true });
  } catch (error) {
    return apiError(error);
  }
}
