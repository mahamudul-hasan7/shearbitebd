import { loadDatabaseEnv, usesEmbeddedDatabase } from "./database-env.mjs";
import "./ensure-secrets.mjs";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";

loadDatabaseEnv();
const localSetup = usesEmbeddedDatabase();
for (const args of [
  ["node_modules/prisma/build/index.js", "generate"],
  ...(localSetup ? [["scripts/local-postgres.mjs", "start"]] : []),
  ["scripts/db-command.mjs", "migrate", "deploy"],
  ...(localSetup && process.env.SHAREBITE_DEMO_MODE === "true" && existsSync("data/db.json")
    ? [["node_modules/tsx/dist/cli.mjs", "scripts/import-legacy-data.ts"]]
    : []),
  ["node_modules/tsx/dist/cli.mjs", "scripts/restore-account-reviews.ts"],
  ["node_modules/tsx/dist/cli.mjs", "scripts/setup-local-admin.ts"],
]) {
  const child = spawn(process.execPath, args, {
    stdio: "inherit",
    windowsHide: true,
  });
  const [code] = await once(child, "exit");
  if (args[0] === "scripts/local-postgres.mjs" && code === 0) loadDatabaseEnv();
  if (code !== 0) {
    process.exitCode = code ?? 1;
    break;
  }
}
