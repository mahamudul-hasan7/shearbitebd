import assert from "node:assert/strict";
import test from "node:test";
import { inReach, pickupEta, recoveryPlan } from "../src/lib/rescue-recovery";
import { buildRescueProgress } from "../src/lib/rescue-progress";

const baseline = new Date("2026-12-23T12:00:00Z");
const time = (minutes: number) => new Date(+baseline + minutes * 60000);
const plan = (minutes: number) =>
  recoveryPlan(baseline, time(120), time(minutes), "LOW");

test("expand rider notifications without changing assignment eligibility", () => {
  assert.deepEqual(
    [0, 4, 5, 9, 10, 15].map((m) => plan(m).riderRadius),
    [3, 3, 5, 5, 10, 10],
  );
  assert.equal(plan(14).dispatchAlert, false);
  assert.equal(plan(15).dispatchAlert, true);
});

test("new NGO areas, priority and escalation use the earlier pickup cutoff", () => {
  assert.deepEqual(
    [0, 14, 15, 30].map((m) => plan(m).ngoRadius),
    [3, 3, 5, 10],
  );
  assert.deepEqual(
    [0, 30, 90].map((m) => plan(m).priority),
    ["LOW", "HIGH", "URGENT"],
  );
  assert.equal(plan(59).unclaimedAlert, false);
  assert.equal(plan(60).unclaimedAlert, true);
  assert.equal(plan(120).open, false);
  assert.equal(
    recoveryPlan(baseline, time(90), baseline, "URGENT").priority,
    "URGENT",
  );
  assert.equal(
    recoveryPlan(baseline, time(12), baseline, "MEDIUM").riderRadius,
    10,
  );
});

test("alert distance uses saved coordinates with a service area fallback", () => {
  const pickup = { latitude: 23.78, longitude: 90.41 };
  const base = { latitude: 23.82, longitude: 90.41 };
  assert.equal(inReach(pickup, base, "Badda", ["Badda"], 3), false);
  assert.equal(inReach(pickup, base, "Badda", ["Badda"], 5), true);
  assert.equal(inReach(pickup, undefined, "Badda", [""], 10), false);
  assert.equal(inReach(pickup, undefined, "South Badda", ["Badda"], 3), true);
  assert.ok(+pickupEta(base, pickup, baseline) > +baseline);
});

test("NGO self-collection retains six checkpoints without crediting a rider", () => {
  const model = buildRescueProgress({ status: "ASSIGNED", selfPickup: true });
  assert.equal(model.steps.length, 6);
  assert.equal(model.title, "NGO self-pickup");
  assert.equal(model.steps[2].icon, "ngo");
  assert.equal(
    buildRescueProgress({ status: "ASSIGNED" }).title,
    "Rider assigned",
  );
});
