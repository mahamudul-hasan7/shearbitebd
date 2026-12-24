import type { PriorityLevel } from "@prisma/client";
import { distanceKm } from "./locations";
import type { Coordinates } from "@/types/domain";

export function recoveryPlan(
  start: Date,
  cutoff: Date,
  now: Date,
  priority: PriorityLevel,
) {
  const elapsed = Math.max(0, (now.getTime() - start.getTime()) / 60_000);
  const remaining = (cutoff.getTime() - now.getTime()) / 60_000;
  const urgent = remaining <= 30;
  const high = remaining <= 90;
  return {
    open: remaining > 0,
    priority: urgent
      ? "URGENT"
      : high && priority !== "URGENT"
        ? "HIGH"
        : priority,
    ngoRadius:
      elapsed >= 30 || urgent ? 10 : elapsed >= 15 || remaining <= 60 ? 5 : 3,
    riderRadius:
      elapsed >= 10 || remaining <= 15 ? 10 : elapsed >= 5 || urgent ? 5 : 3,
    unclaimedAlert: elapsed >= 60 || remaining <= 60,
    dispatchAlert: elapsed >= 15 || remaining <= 10,
  } as const;
}

export function inReach(
  pickup: Coordinates | undefined,
  base: Coordinates | undefined,
  area: string,
  serviceAreas: string[],
  radius: number,
) {
  if (pickup && base) return distanceKm(pickup, base) <= radius;
  const normalized = area.toLowerCase();
  return serviceAreas.some(
    (name) => name.trim() && normalized.includes(name.trim().toLowerCase()),
  );
}

// A rough distance estimate, never a routing or traffic prediction.
export function pickupEta(
  position: Coordinates,
  pickup: Coordinates,
  at: Date,
) {
  const minutes = Math.max(
    1,
    Math.ceil((distanceKm(position, pickup) * 1.3 * 60) / 18),
  );
  return new Date(at.getTime() + minutes * 60_000);
}
