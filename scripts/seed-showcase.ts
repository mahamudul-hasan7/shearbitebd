import { isDemoMode } from "./demo-mode.mjs";
import { loadDatabaseEnv } from "./database-env.mjs";
import { prepareShowcase } from "./showcase-data";
async function main() {
  loadDatabaseEnv();
  if (!isDemoMode()) throw new Error("Demo data is disabled. Use an isolated local demo database.");
  const { prisma } = await import("../src/lib/prisma");
  try {
    const result = await prepareShowcase(prisma, { reset: process.argv.includes("--reset"), refreshExpired: process.argv.includes("--refresh-expired") });
    console.log(`DEMO showcase ready: ${result.created} posts created, ${result.refreshed} unused posts refreshed; ${result.total} sample posts. Existing real users and posts were preserved.`);
    if (!result.created && !result.refreshed) console.log("Existing demo progress was kept. Use run-project.bat --prepare-demo --reset or npm run demo:reset to restore this showcase with current food times.");
  } finally { await prisma.$disconnect(); }
}
main().catch((error) => { console.error(error instanceof Error ? error.message : "Demo preparation failed."); process.exitCode = 1; });
