import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { currentAuth } from "@/lib/auth/server";
import { getVapidPublicKey, isWebPushConfigured } from "@/lib/push/web-push";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const auth = await currentAuth();
    const enabled = isWebPushConfigured();
    const publicKey = getVapidPublicKey();
    let subscriptionCount = 0;
    let currentEndpointActive = false;
    const endpoint = new URL(request.url).searchParams.get("endpoint")?.trim();

    if (auth) {
      const subs = await prisma.pushSubscription.findMany({
        where: { userId: auth.user.id },
        select: { endpoint: true },
      });
      subscriptionCount = subs.length;
      if (endpoint) {
        currentEndpointActive = subs.some((s) => s.endpoint === endpoint);
      }
    }

    return NextResponse.json(
      { enabled, publicKey, subscriptionCount, currentEndpointActive },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiError(error);
  }
}
