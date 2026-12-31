import { PriorityLevel } from "../constants/domain";
import { collectionTime, pickupDeadline } from "../pickup-deadline";

export interface RescueTimeRemaining {
  milliseconds: number;
  hours: number;
  minutes: number;
  isExpired: boolean;
  label: string;
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function getRescueTimeRemaining(deadline: string, now = Date.now()): RescueTimeRemaining {
  const deadlineTime = Date.parse(deadline);
  const remaining = Number.isFinite(deadlineTime) ? Math.max(0, deadlineTime - now) : 0;
  const totalMinutes = Math.floor(remaining / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const isExpired = !Number.isFinite(deadlineTime) || deadlineTime <= now;

  return {
    milliseconds: remaining,
    hours,
    minutes,
    isExpired,
    label: isExpired ? "Deadline passed" : hours > 0 ? `${hours}h ${minutes}m remaining` : `${minutes}m remaining`,
  };
}

// Published priority is an output, never a bonus fed back into the score.
export function pickupUrgency(cutoff: number, now = Date.now()) {
  const left = cutoff - now;
  if (!Number.isFinite(left) || left <= 0) return null;
  const minutes = left / 60_000;
  const score = minutes <= 30 ? 95 : minutes <= 60 ? 80 : minutes <= 120 ? 65
    : minutes <= 240 ? 50 : minutes <= 480 ? 35 : 20;
  const level = score >= 85 ? "critical" : score >= 65 ? "high" : score >= 45 ? "urgent"
    : score >= 25 ? "soon" : "normal";
  const priority = score >= 85 ? PriorityLevel.URGENT : score >= 65 ? PriorityLevel.HIGH
    : score >= 35 ? PriorityLevel.MEDIUM : PriorityLevel.LOW;
  const dispatch = score >= 85 ? "critical" : score >= 65 ? "high" : "normal";
  return { score, level, priority, dispatch } as const;
}

export function pickupPriority(safeUntil: string, windowEnd: string, now = Date.now()) {
  return pickupUrgency(Date.parse(pickupDeadline(safeUntil, windowEnd)), now)?.priority ?? PriorityLevel.LOW;
}

export function liveDonationPriority(food: Parameters<typeof collectionTime>[0] & {
  status: string; priority: string;
}, now: number | null) {
  if (!now || !["AVAILABLE", "PUBLISHED", "RESERVED", "ASSIGNED"].includes(food.status)) return food.priority;
  return pickupUrgency(collectionTime(food), now)?.priority;
}

export function getMatchScoreDisplay(score: number) {
  const normalized = clamp(Math.round(score), 0, 100);
  const label = normalized >= 85 ? "Excellent match" : normalized >= 70 ? "Strong match" : normalized >= 50 ? "Good match" : "Limited match";
  return { score: normalized, label, text: `${normalized}% match` };
}
