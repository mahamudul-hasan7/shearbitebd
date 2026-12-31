import test from "node:test";
import assert from "node:assert/strict";
import { liveDonationPriority, pickupPriority, pickupUrgency } from "../src/lib/selectors/donation-selectors";
import { collectionTime, missionDeadline } from "../src/lib/pickup-deadline";

const now = Date.parse("2026-01-01T00:00:00Z");
const later = (minutes: number) => new Date(now + minutes * 60000).toISOString();

test("urgency changes at each inclusive boundary; expired food has no score", () => {
  for (const [minutes, score, level, priority, dispatch] of [
    [481, 20, "normal", "LOW", "normal"],
    [480, 35, "soon", "MEDIUM", "normal"],
    [240, 50, "urgent", "MEDIUM", "normal"],
    [120, 65, "high", "HIGH", "high"],
    [60, 80, "high", "HIGH", "high"],
    [30, 95, "critical", "URGENT", "critical"],
  ] as const) {
    assert.deepEqual(pickupUrgency(now + minutes * 60000, now), { score, level, priority, dispatch });
  }
  assert.equal(pickupUrgency(now + 1, now)?.score, 95);
  for (const cutoff of [now, now - 1, NaN]) assert.equal(pickupUrgency(cutoff, now), null);
});

test("active items use the earlier cutoff without accumulating previously saved priority", () => {
  const food = { status: "AVAILABLE", safePickupDeadline: later(180), pickup: {windowEnd: later(150)}, priority: "HIGH" };
  assert.equal(pickupUrgency(collectionTime(food), now)?.score, 50);
  assert.equal(pickupPriority(later(150), later(180), now), "MEDIUM");
  assert.equal(pickupPriority(later(180), later(30), now), "URGENT");
  assert.equal(liveDonationPriority(food, now), "MEDIUM");
  assert.equal(liveDonationPriority(food, now + 30 * 60000), "HIGH");
  assert.equal(liveDonationPriority(food, now + 120 * 60000), "URGENT");
  assert.equal(liveDonationPriority(food, now + 150 * 60000), undefined);
  assert.equal(liveDonationPriority({...food, status:"DELIVERED"}, now), "HIGH");
  assert.equal(missionDeadline({safeDeadline: later(180), pickupWindowEnd: later(150), pickedUpAt: later(130)}), later(180));
});
