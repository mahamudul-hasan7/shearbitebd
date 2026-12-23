import fs from "node:fs";
import { parseEnv } from "node:util";

const inheritedEnvironment = { ...process.env };

export function loadDatabaseEnv() {
  // Match Next's local precedence without printing credentials.
  const configured = {};
  for (const file of [".env", ".env.local"]) {
    if (fs.existsSync(file)) Object.assign(configured, parseEnv(fs.readFileSync(file, "utf8")));
  }
  for (const [key, value] of Object.entries(configured)) {
    if (inheritedEnvironment[key] === undefined) process.env[key] = value;
  }
}

// The embedded launcher may move its own cluster to another port on restart.
export function usesEmbeddedDatabase(databaseUrl = process.env.DATABASE_URL) {
  if (!databaseUrl) return true;
  const path = ".local-postgres/credentials.json";
  if (!fs.existsSync(path)) return false;
  const config = JSON.parse(fs.readFileSync(path, "utf8"));
  const url = new URL(databaseUrl);
  return url.hostname === "127.0.0.1" && url.pathname === "/sharebite_bd"
    && decodeURIComponent(url.username) === config.user
    && decodeURIComponent(url.password) === config.password;
}
