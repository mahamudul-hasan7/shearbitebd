import test from "node:test";
import assert from "node:assert/strict";
import { formatQueueAge } from "../src/features/admin/queue-age";

test("admin queue switches from minutes to hours, days and the Dhaka calendar date", () => {
  const now = Date.parse("2027-01-08T19:00:00Z");
  const at = (minutes: number, language: "bn" | "en" = "en") =>
    formatQueueAge(
      new Date(now - minutes * 60000).toISOString(),
      now,
      language,
    );
  assert.equal(at(-1), "Just now");
  assert.match(at(59), /59 min/);
  assert.match(at(60), /1 hr/);
  assert.match(at(1440), /1 day/);
  assert.match(at(7 * 1440), /2 Jan 2027/);
  assert.match(at(125, "bn"), /২/);
  assert.equal(formatQueueAge("invalid", now, "bn"), "—");
});
