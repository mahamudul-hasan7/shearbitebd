import { spawn } from "node:child_process";
import { once } from "node:events";
import { loadDatabaseEnv, usesEmbeddedDatabase } from "./database-env.mjs";
loadDatabaseEnv();
const local = usesEmbeddedDatabase();
if (
  !local ||
  (process.env.SHAREBITE_DEMO_MODE !== undefined &&
    process.env.SHAREBITE_DEMO_MODE !== "true")
)
  throw new Error("Use only the local embedded demo database.");
const reset = process.argv.includes("--reset");
const commands = [
  ["scripts/ensure-secrets.mjs"],
  ["node_modules/prisma/build/index.js", "generate"],
  ...(local ? [["scripts/local-postgres.mjs", "start"]] : []),
  ["scripts/db-command.mjs", "migrate", "deploy"],
  ["node_modules/tsx/dist/cli.mjs", "prisma/seed.ts"],
  ["node_modules/tsx/dist/cli.mjs", "scripts/setup-local-admin.ts"],
  [
    "node_modules/tsx/dist/cli.mjs",
    "scripts/seed-showcase.ts",
    ...(reset ? ["--reset"] : []),
  ],
  ...(local ? [["scripts/database-setup-state.mjs", "mark"]] : []),
];
for (const args of commands) {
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
