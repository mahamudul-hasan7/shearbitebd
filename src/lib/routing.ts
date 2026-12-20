import { distanceKm, isCoordinates } from "@/lib/locations";
import type { Coordinates } from "@/types/domain";

export type RoutingProfile = "driving" | "cycling";

export interface RoadRouteResult {
  path: Coordinates[];
  distanceKm: number;
  durationMin: number;
  source: "osrm" | "estimate";
  profile: RoutingProfile;
  cached?: boolean;
}

export interface EtaDeadlineCheck {
  status: "on_time" | "tight" | "late";
  minutesMargin: number;
  arrivalIso: string;
}

const CACHE_TTL_MS = 15 * 60_000;
const MAX_CACHE_ENTRIES = 200;

const globalForRouting = globalThis as unknown as {
  sharebiteRouteCache?: Map<string, { expiresAt: number; value: RoadRouteResult }>;
};

function getCache() {
  if (!globalForRouting.sharebiteRouteCache) {
    globalForRouting.sharebiteRouteCache = new Map();
  }
  return globalForRouting.sharebiteRouteCache;
}

function roundCoord(value: number): string {
  return value.toFixed(4);
}

export function buildRouteCacheKey(from: Coordinates, to: Coordinates, profile: RoutingProfile): string {
  return `${profile}:${roundCoord(from.latitude)},${roundCoord(from.longitude)}->${roundCoord(to.latitude)},${roundCoord(to.longitude)}`;
}

export function estimateRoadFallback(
  from: Coordinates,
  to: Coordinates,
  profile: RoutingProfile = "driving",
): RoadRouteResult {
  const straight = distanceKm(from, to);
  // Conservative urban road-winding factor and average Dhaka city speed.
  const roadKm = Math.max(0.1, Number((straight * 1.32).toFixed(2)));
  const speedKmh = profile === "cycling" ? 13 : 22;
  const durationMin = Math.max(1, Math.round((roadKm / speedKmh) * 60));
  return {
    path: [from, to],
    distanceKm: roadKm,
    durationMin,
    source: "estimate",
    profile,
  };
}

export function evaluateEtaDeadline(
  durationMin: number | undefined,
  deadlineIso: string | undefined,
  nowMs = Date.now(),
): EtaDeadlineCheck | undefined {
  if (durationMin === undefined || !Number.isFinite(durationMin) || !deadlineIso) return undefined;
  const deadlineMs = Date.parse(deadlineIso);
  if (!Number.isFinite(deadlineMs)) return undefined;
  const arrivalMs = nowMs + Math.max(0, durationMin) * 60_000;
  const minutesMargin = Math.round((deadlineMs - arrivalMs) / 60_000);
  const status: EtaDeadlineCheck["status"] =
    minutesMargin < 0 ? "late" : minutesMargin <= 15 ? "tight" : "on_time";
  return {
    status,
    minutesMargin,
    arrivalIso: new Date(arrivalMs).toISOString(),
  };
}

export async function fetchRoadRoute(
  from: Coordinates,
  to: Coordinates,
  profile: RoutingProfile = "driving",
): Promise<RoadRouteResult> {
  if (!isCoordinates(from) || !isCoordinates(to)) {
    throw new Error("Invalid route coordinates.");
  }

  const cache = getCache();
  const key = buildRouteCacheKey(from, to, profile);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.value, cached: true };
  }

  const baseUrl = (process.env.OSRM_BASE_URL?.trim() || "https://router.project-osrm.org").replace(/\/+$/, "");
  const osrmProfile = profile === "cycling" ? "cycling" : "driving";
  const url = `${baseUrl}/route/v1/${osrmProfile}/${from.longitude},${from.latitude};${to.longitude},${to.latitude}?overview=full&geometries=geojson`;

  let result: RoadRouteResult;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
    if (!response.ok) throw new Error(`OSRM HTTP ${response.status}`);
    const data = (await response.json()) as {
      routes?: Array<{
        distance?: number;
        duration?: number;
        geometry?: { coordinates?: [number, number][] };
      }>;
    };
    const first = data.routes?.[0];
    const coords = first?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) {
      throw new Error("OSRM returned no route geometry.");
    }
    const distKm = Number.isFinite(first?.distance)
      ? Math.max(0.05, Number(((first!.distance as number) / 1000).toFixed(2)))
      : distanceKm(from, to);
    const durMin = Number.isFinite(first?.duration)
      ? Math.max(1, Math.round((first!.duration as number) / 60))
      : estimateRoadFallback(from, to, profile).durationMin;

    result = {
      path: coords.map(([lon, lat]) => ({ latitude: lat, longitude: lon })),
      distanceKm: distKm,
      durationMin: durMin,
      source: "osrm",
      profile,
    };
  } catch {
    result = estimateRoadFallback(from, to, profile);
  }

  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value: result });
  return { ...result, cached: false };
}
