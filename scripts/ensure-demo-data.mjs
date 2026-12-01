import { spawn } from "node:child_process";
import { once } from "node:events";

// Normal launchers and npm dev/demo all enter through ensure-database.mjs.
// This fills missing synthetic records without requiring a separate preparation step.
for (const script of ["prisma/seed.ts", "scripts/seed-showcase.ts"]) {
  const child = spawn(process.execPath, ["node_modules/tsx/dist/cli.mjs", script, ...(script.endsWith("seed-showcase.ts") ? ["--refresh-expired"] : [])], { stdio: "inherit", windowsHide: true });
  try {
    const [code] = await once(child, "exit");
    if (code === 0) continue;
  } catch (error) { console.warn(`[DEMO] ${error.message}`); }
  // A restricted demo account or a data collision must not stop ordinary users.
  console.warn("[DEMO] Sample posts could not be prepared. Existing work was preserved. Run npm run demo:prepare to inspect the problem.");
  break;
}
