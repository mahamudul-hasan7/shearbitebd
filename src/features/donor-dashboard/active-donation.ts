import { DonationStatus } from "../../lib/constants/statuses";
import type { DonationView } from "../../types/domain";

type Post = Pick<DonationView, "publishedAt" | "createdAt">;
type Rescue = Post & Pick<DonationView, "status">;

const activeStatuses = new Set<DonationStatus>([
  DonationStatus.DISPUTED, DonationStatus.PICKED_UP, DonationStatus.ASSIGNED,
  DonationStatus.RESERVED, DonationStatus.DELIVERED, DonationStatus.AVAILABLE,
  DonationStatus.PUBLISHED,
]);

function postedAt(post: Post) {
  const published = Date.parse(post.publishedAt ?? "");
  return Number.isFinite(published) ? published : Date.parse(post.createdAt);
}

// Draft creation, pickup progress and edits must not move an older post to the front.
export function newestPostFirst(a: Post, b: Post) {
  return postedAt(b) - postedAt(a) || Date.parse(b.createdAt) - Date.parse(a.createdAt);
}

export function selectActiveDonations<T extends Rescue>(donations: T[]): T[] {
  return donations.filter(item => activeStatuses.has(item.status)).sort(newestPostFirst);
}

export function selectActiveDonation<T extends Rescue>(donations: T[]): T | undefined {
  return selectActiveDonations(donations)[0];
}
