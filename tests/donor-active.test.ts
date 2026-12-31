import assert from "node:assert/strict";
import test from "node:test";
import { newestPostFirst, selectActiveDonation, selectActiveDonations } from "../src/features/donor-dashboard/active-donation";
import { DonationStatus } from "../src/lib/constants/statuses";

const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 12, minute)).toISOString();
const food = (status: DonationStatus, minute: number) => ({ status, createdAt: at(minute), publishedAt: at(minute) });

test("newest publication wins across all active stages without mutating the input", () => {
  const picked = { ...food(DonationStatus.PICKED_UP, 1), updatedAt: at(10), safePickupDeadline: at(12) };
  const held = food(DonationStatus.DISPUTED, 2);
  const assigned = food(DonationStatus.ASSIGNED, 3);
  const available = { ...food(DonationStatus.AVAILABLE, 4), safePickupDeadline: at(55) };
  const items = [picked, available, held, assigned];
  assert.equal(selectActiveDonation(items), available);
  assert.deepEqual(selectActiveDonations(items), [available, assigned, picked]);
  assert.deepEqual(items, [picked, available, held, assigned]);
});

test("publishing an earlier draft puts it first and missing publish dates use creation time", () => {
  const published = { ...food(DonationStatus.AVAILABLE, 1), publishedAt: at(8) };
  const legacy = { status: DonationStatus.DELIVERED, createdAt: at(5) };
  const reserved = food(DonationStatus.RESERVED, 3);
  assert.deepEqual(selectActiveDonations([reserved, legacy, published]), [published, legacy, reserved]);
  assert.deepEqual([reserved, published, legacy].sort(newestPostFirst), [published, legacy, reserved]);
});

test("the active queue excludes drafts, paused, cancelled, expired and distributed food", () => {
  const closed = [DonationStatus.DRAFT, DonationStatus.DISPUTED, DonationStatus.CANCELLED, DonationStatus.EXPIRED, DonationStatus.DISTRIBUTED].map(food);
  assert.equal(selectActiveDonation(closed), undefined);
  const open = food(DonationStatus.PUBLISHED, 0);
  assert.deepEqual(selectActiveDonations([...closed, open]), [open]);
});

test("prioritise upcoming collections, ignoring completed pickups and elapsed windows", () => {
  const early = {...food(DonationStatus.AVAILABLE,1),safePickupDeadline:at(180),pickup:{windowEnd:at(30)}};
  const later = {...food(DonationStatus.ASSIGNED,2),safePickupDeadline:at(60)};
  const picked = {...food(DonationStatus.PICKED_UP,3),safePickupDeadline:at(15)};
  const expired = {...food(DonationStatus.AVAILABLE,4),safePickupDeadline:at(5)};
  assert.deepEqual(selectActiveDonations([expired,picked,later,early],Date.parse(at(10))),[early,later,expired,picked]);
});
