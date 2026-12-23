import { isDemoMode } from "./demo-mode.mjs";
import fs from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { loadDatabaseEnv, usesEmbeddedDatabase } from "./database-env.mjs";
import "./ensure-secrets.mjs";

loadDatabaseEnv();
if (process.env.DATABASE_URL && usesEmbeddedDatabase()) {
  const url = new URL(process.env.DATABASE_URL);
  const child = spawn(
    process.execPath,
    ["scripts/local-postgres.mjs", "start"],
    { stdio: "inherit", windowsHide: true },
  );
  const [code] = await once(child, "exit");
  process.exitCode = code ?? 1;
  if (code === 0) {
    // Starting/recovering our cluster can select a different port. Child
    // preparation scripts inherit this process's env, so refresh it too.
    const running = JSON.parse(
      fs.readFileSync(".local-postgres/credentials.json", "utf8"),
    );
    url.port = String(running.port);
    process.env.DATABASE_URL = url.href;
  }
}

// Apply the review policy for npm dev/demo as well as the Windows launchers.
if (process.env.DATABASE_URL && !process.exitCode) {
  const child = spawn(
    process.execPath,
    ["node_modules/tsx/dist/cli.mjs", "scripts/restore-account-reviews.ts"],
    {
      stdio: "inherit",
      windowsHide: true,
    },
  );
  const [code] = await once(child, "exit");
  process.exitCode = code ?? 1;
}

// Never seed demo records into a public workspace.
if (isDemoMode() && !process.exitCode) {
  const child = spawn(process.execPath, ["scripts/ensure-demo-data.mjs"], {
    stdio: "inherit",
    windowsHide: true,
  });
  const [code] = await once(child, "exit");
  process.exitCode = code ?? 1;
}
