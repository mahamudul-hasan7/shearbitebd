import { spawn } from "node:child_process";
import { once } from "node:events";

// Normal launchers and npm dev/demo all enter through ensure-database.mjs.
// Keep login accounts ready without auto-seeding sample posts/claims/requests.
// Set SHAREBITE_SEED_SHOWCASE=true or run npm run demo:prepare to add showcase data.
const scripts = ["prisma/seed.ts"];
if (process.env.SHAREBITE_SEED_SHOWCASE === "true") scripts.push("scripts/seed-showcase.ts");
for (const script of scripts) {
  const child = spawn(process.execPath, ["node_modules/tsx/dist/cli.mjs", script, ...(script.endsWith("seed-showcase.ts") ? ["--refresh-expired"] : [])], { stdio: "inherit", windowsHide: true });
  try {
    const [code] = await once(child, "exit");
    if (code === 0) continue;
  } catch (error) { console.warn(`[DEMO] ${error.message}`); }
  // A restricted demo account or a data collision must not stop ordinary users.
  console.warn("[DEMO] Sample posts could not be prepared. Existing work was preserved. Run npm run demo:prepare to inspect the problem.");
  break;
}
