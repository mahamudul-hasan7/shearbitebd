import assert from "node:assert/strict";
import test from "node:test";
import { pickupDeadline, missionDeadline, collectionTime, earliestCollection } from "../src/lib/pickup-deadline";

const first = "2026-12-18T13:00:00+06:00";
const second = "2026-12-18T14:00:00+06:00";
const last = "2026-12-18T15:00:00+06:00";

test("rider pickup and delivery use different cutoffs", () => {
  const mission = { safeDeadline: last, pickupWindowEnd: first };
  assert.equal(missionDeadline({ ...mission, claimStatus: "ASSIGNED" }), first);
  assert.equal(missionDeadline({ ...mission, claimStatus: "PICKED_UP" }), last);
  assert.equal(missionDeadline({ ...mission, pickedUpAt: first }), last);
  assert.equal(pickupDeadline(first, last), first);
  assert.equal(pickupDeadline(last), last);
  assert.equal(pickupDeadline(last, "invalid"), last);
});

test("NGO priority follows the pickup window even if food stays safe longer", () => {
  const urgent = { safePickupDeadline: last, pickup: { windowEnd: first } };
  const later = { safePickupDeadline: second, pickup: { windowEnd: second } };
  assert.equal([later, urgent].sort(earliestCollection)[0], urgent);
  assert.equal(collectionTime(urgent), Date.parse("2026-12-18T07:00:00Z"));
  assert.deepEqual([later, urgent].filter(food => collectionTime(food) > Date.parse(first)), [later]);
});
