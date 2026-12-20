import { NextResponse } from "next/server";
import { ApiError, apiError, requireAuth } from "@/lib/api";
import { readObjectBody } from "@/lib/auth/server";
import { isWebPushConfigured, validatePushSubscriptionInput } from "@/lib/push/web-push";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const { user } = await requireAuth();
    if (!isWebPushConfigured()) {
      throw new ApiError(503, "Web Push notifications are not configured on this server.");
    }
    const body = await readObjectBody(request);
    const parsed = validatePushSubscriptionInput(body?.subscription ?? body);
    if ("error" in parsed) {
      throw new ApiError(422, parsed.error);
    }

    await prisma.pushSubscription.upsert({
      where: { endpoint: parsed.endpoint },
      create: {
        userId: user.id,
        endpoint: parsed.endpoint,
        p256dh: parsed.p256dh,
        auth: parsed.auth,
        userAgent: request.headers.get("user-agent")?.slice(0, 280) || null,
      },
      update: {
        userId: user.id,
        p256dh: parsed.p256dh,
        auth: parsed.auth,
        userAgent: request.headers.get("user-agent")?.slice(0, 280) || null,
      },
    });

    const subscriptionCount = await prisma.pushSubscription.count({ where: { userId: user.id } });
    return NextResponse.json({ subscribed: true, subscriptionCount }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { user } = await requireAuth();
    const body = await readObjectBody(request);
    const endpoint = typeof body?.endpoint === "string" ? body.endpoint.trim() : "";
    if (!endpoint) throw new ApiError(400, "Subscription endpoint is required.");

    const deleted = await prisma.pushSubscription.deleteMany({
      where: { userId: user.id, endpoint },
    });
    const subscriptionCount = await prisma.pushSubscription.count({ where: { userId: user.id } });
    return NextResponse.json({ removed: deleted.count, subscriptionCount });
  } catch (error) {
    return apiError(error);
  }
}
