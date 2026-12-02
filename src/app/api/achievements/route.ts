import { NextResponse } from "next/server";
import { apiError, requireAuth } from "@/lib/api";
import { getAchievements } from "@/lib/db/achievements";

export async function GET(request: Request) {
  try {
    const { user } = await requireAuth();
    const includeLeaderboard = new URL(request.url).searchParams.get("leaderboard") === "1";
    return NextResponse.json(await getAchievements(user, includeLeaderboard), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return apiError(error);
  }
}
