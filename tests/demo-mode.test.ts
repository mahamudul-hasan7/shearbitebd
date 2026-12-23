import { test } from "node:test";
import assert from "node:assert/strict";
import { isDemoMode } from "../scripts/demo-mode.mjs";

test("Demo tools require explicit opt-in and a local ShareBite database", () => {
  const local = "postgresql://localhost:5433/sharebite_bd?schema=public";
  const env = { DATABASE_URL: local, SHAREBITE_DEMO_MODE: "true" };
  assert.equal(isDemoMode({ DATABASE_URL: local }), false);
  assert.equal(isDemoMode({ ...env, SHAREBITE_DEMO_MODE: "false" }), false);
  assert.equal(isDemoMode(env), true);
  for (const DATABASE_URL of [
    "",
    "invalid",
    "https://localhost/sharebite_bd",
    "postgresql://db.example/sharebite_bd",
    "postgres://127.0.0.1/live",
  ]) {
    assert.equal(isDemoMode({ ...env, DATABASE_URL }), false);
  }
});
