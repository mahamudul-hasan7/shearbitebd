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
      select: { id: true, email: true, displayName: true, role: true },
    });

    if (user) {
      const admins = await prisma.user.findMany({
        where: { role: "ADMIN", isActive: true, deletedAt: null },
        select: { id: true },
      });
      if (admins.length > 0) {
        await prisma.notification.createMany({
          data: admins.map((admin) => ({
            userId: admin.id,
            type: "SYSTEM",
            priority: "HIGH",
            title: "Account recovery request",
            message: `Recovery requested for ${user.email} (${user.role} · ${user.displayName}). Verify identity before resetting access.`,
            href: "/admin/users",
          })),
        });
        emitRescueEvent("auth.recovery", `Recovery request logged for ${user.role}`);
      }
    }

    // Generic response prevents account enumeration while logging valid requests for operators.
    return NextResponse.json({ accepted: true });
  } catch (error) {
    return apiError(error);
  }
}
