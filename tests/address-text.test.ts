import assert from "node:assert/strict";
import { test } from "node:test";
import { addressText } from "../src/lib/locations";

test("old snapshots and new structured addresses render the same handover location", () => {
  const expected = "Demo campus kitchen, Badda, Dhaka";
  assert.equal(addressText(expected, "Badda, Dhaka", "Dhaka"), expected);
  assert.equal(addressText("Demo campus kitchen", "Badda", "Dhaka"), expected);
  assert.equal(addressText("Demo campus kitchen, Badda", " badda ", "Dhaka"), expected);
});

test("address lines retain distinct landmarks and multilingual names", () => {
  assert.equal(addressText("Dhaka Road, North Badda", "Badda", "Dhaka", "1212"), "Dhaka Road, North Badda, Badda, Dhaka, 1212");
  assert.equal(addressText("গেট ২, বাড্ডা", "বাড্ডা, ঢাকা", "ঢাকা"), "গেট ২, বাড্ডা, ঢাকা");
  assert.equal(addressText(undefined, "", null), "");
});
