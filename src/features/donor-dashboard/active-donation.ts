import { DonationStatus } from "../../lib/constants/statuses";
import type { DonationView } from "../../types/domain";

import { pickupDeadline } from "../../lib/pickup-deadline";
import { pickupUrgency } from "../../lib/selectors/donation-selectors";

type Post = Pick<DonationView, "publishedAt" | "createdAt">;
type Rescue = Post &
  Pick<DonationView, "status"> & {
    safePickupDeadline?: string;
    pickup?: { windowEnd?: string };
  };

export const ACTIVE_DONATIONS: readonly DonationStatus[] = [
  DonationStatus.PICKED_UP,
  DonationStatus.ASSIGNED,
  DonationStatus.RESERVED,
  DonationStatus.DELIVERED,
  DonationStatus.AVAILABLE,
  DonationStatus.PUBLISHED,
];

function postedAt(post: Post) {
  const published = Date.parse(post.publishedAt ?? "");
  return Number.isFinite(published) ? published : Date.parse(post.createdAt);
}

// Draft creation, pickup progress and edits must not move an older post to the front.
export function newestPostFirst(a: Post, b: Post) {
  return (
    postedAt(b) - postedAt(a) ||
    Date.parse(b.createdAt) - Date.parse(a.createdAt)
  );
}

// Keep the recent list chronological. Only the spotlight prioritises time-sensitive pickups.
export function urgentPickup(post: Rescue, now: number) {
  if (
    !post.safePickupDeadline ||
    post.status === DonationStatus.PICKED_UP ||
    post.status === DonationStatus.DELIVERED
  )
    return;
  const cutoff = Date.parse(
    pickupDeadline(post.safePickupDeadline, post.pickup?.windowEnd),
  );
  const urgency = pickupUrgency(cutoff, now);
  if (urgency && urgency.dispatch !== "normal") return cutoff;
}

export function selectActiveDonations<T extends Rescue>(
  donations: T[],
  now = Date.now(),
): T[] {
  return donations
    .filter((item) => ACTIVE_DONATIONS.includes(item.status))
    .sort(
      (a, b) =>
        (urgentPickup(a, now) ?? Infinity) -
          (urgentPickup(b, now) ?? Infinity) || newestPostFirst(a, b),
    );
}

export function selectActiveDonation<T extends Rescue>(
  donations: T[],
): T | undefined {
  return selectActiveDonations(donations)[0];
}
