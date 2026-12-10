import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCsvContent } from "../src/lib/export-csv";

test("buildCsvContent adds UTF-8 BOM, escapes quotes/commas, and guards spreadsheet formulas", () => {
  const csv = buildCsvContent(
    ["Title", "Meals", "Area"],
    [
      ["Biriyani, \"Fresh\"", 120, "Gulshan 2"],
      ["=SUM(A1:A2)", 0, "Banani\nDhaka"],
    ],
  );

  assert.equal(csv.startsWith("\uFEFF"), true);
  assert.match(csv, /^\uFEFFTitle,Meals,Area/m);
  assert.match(csv, /"Biriyani, ""Fresh""",120,Gulshan 2/);
  assert.match(csv, /'=SUM\(A1:A2\),0,"Banani\nDhaka"/);
});
