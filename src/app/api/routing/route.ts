import { NextResponse } from "next/server";
import { ApiError, apiError, requireAuth } from "@/lib/api";
import { isCoordinates } from "@/lib/locations";
import { fetchRoadRoute, type RoutingProfile } from "@/lib/routing";

function parseCoord(raw: string | null): number | null {
  if (!raw) return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

export async function GET(request: Request) {
  try {
    await requireAuth();
    const params = new URL(request.url).searchParams;
    const fromLat = parseCoord(params.get("fromLat"));
    const fromLng = parseCoord(params.get("fromLng"));
    const toLat = parseCoord(params.get("toLat"));
    const toLng = parseCoord(params.get("toLng"));
    const profileParam = params.get("profile");
    const profile: RoutingProfile = profileParam === "cycling" ? "cycling" : "driving";

    if (fromLat === null || fromLng === null || toLat === null || toLng === null) {
      throw new ApiError(400, "Valid origin and destination coordinates are required.");
    }
    const from = { latitude: fromLat, longitude: fromLng };
    const to = { latitude: toLat, longitude: toLng };
    if (!isCoordinates(from) || !isCoordinates(to)) {
      throw new ApiError(422, "Coordinates are out of valid geographic bounds.");
    }

    const route = await fetchRoadRoute(from, to, profile);
    return NextResponse.json(route, { headers: { "Cache-Control": "private, max-age=300" } });
  } catch (error) {
    return apiError(error);
  }
}
