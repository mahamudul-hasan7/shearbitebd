import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const cache = "node_modules/.cache/sharebite-launcher";
const readJson = (file) => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; } };
const stable = (value) => JSON.stringify(Object.entries(value ?? {}).sort(([a], [b]) => a.localeCompare(b)));
const compatible = (list, value) => !list || (!list.includes(`!${value}`) && (!list.some(item => !item.startsWith("!")) || list.includes(value) || list.includes("any")));

// npm's installed lock describes this folder, including platform-specific packages.
// Reuse it only when installed packages still match the project's locked versions.
export function dependenciesReady(root) {
  const manifest = readJson(join(root, "package.json"));
  const wanted = readJson(join(root, "package-lock.json"))?.packages;
  const installed = readJson(join(root, "node_modules/.package-lock.json"))?.packages;
  if (!manifest || !wanted?.[""] || !installed) return false;
  for (const key of ["dependencies", "devDependencies", "optionalDependencies"])
    if (stable(manifest[key]) !== stable(wanted[""][key])) return false;
  for (const [name, expected] of Object.entries(wanted)) {
    if (!name) continue;
    const actual = installed[name];
    if (!actual) { if (expected.optional) continue; return false; }
    if (!compatible(actual.os, process.platform) || !compatible(actual.cpu, process.arch)) return false;
    if (["version", "resolved", "integrity"].some(key => expected[key] !== actual[key])) return false;
    const packageInfo = readJson(join(root, name, "package.json"));
    if (!packageInfo || packageInfo.version !== expected.version) return false;
  }
  return true;
}

export function buildFingerprint(root) {
  const hash = createHash("sha256");
  // Next.js output can contain absolute paths and values embedded at build time.
  hash.update(JSON.stringify([1, resolve(root), process.versions.node, process.platform, process.arch]));
  for (const key of Object.keys(process.env).filter(key => key.startsWith("NEXT_PUBLIC_") || key === "SHAREBITE_DEMO_MODE" || key === "SHAREBITE_SHOW_INTRO").sort())
    hash.update(key).update("\0").update(process.env[key]).update("\0");
  const roots = ["src", "public", "prisma/schema.prisma", "scripts/setup-pdf-worker.mjs", "scripts/demo-mode.mjs",
    ...readdirSync(root).filter(name => /^(package(?:-lock)?\.json|tsconfig\.json|(?:next|postcss|tailwind)\.config\.[cm]?[jt]s|(?:middleware|proxy)\.[jt]s|\.env(?:\..+)?)$/.test(name) && name !== ".env.example")];
  function visit(relative) {
    const file = join(root, relative);
    if (!existsSync(file)) return;
    const entries = readdirSync(file, { withFileTypes: true });
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const child = `${relative}/${entry.name}`;
      if (entry.isDirectory()) visit(child);
      else if (entry.isFile()) add(child);
    }
  }
  function add(relative) { hash.update(relative).update("\0").update(readFileSync(join(root, relative))).update("\0"); }
  for (const relative of [...new Set(roots)].sort()) {
    if (!existsSync(join(root, relative))) { hash.update(`missing:${relative}\0`); continue; }
    if (relative === "src" || relative === "public") visit(relative);
    else add(relative);
  }
  return hash.digest("hex");
}

function buildId(root) {
  const required = [".next/BUILD_ID", ".next/required-server-files.json", ".next/prerender-manifest.json", ".next/server/app"];
  if (!required.every(file => existsSync(join(root, file)))) return null;
  return readFileSync(join(root, ".next/BUILD_ID"), "utf8").trim() || null;
}
function save(root, name, value) {
  const file = join(root, cache, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(value));
}
export function buildReady(root) {
  const saved = readJson(join(root, cache, "production.json"));
  const id = buildId(root);
  return Boolean(id && saved && saved.id === id && saved.fingerprint === buildFingerprint(root));
}
export function prepareBuild(root) {
  // A failed/interrupted rebuild must never reuse the previous success marker.
  rmSync(join(root, cache, "production.json"), { force: true });
  save(root, "pending.json", { fingerprint: buildFingerprint(root) });
}
export function markBuild(root) {
  const pending = readJson(join(root, cache, "pending.json"));
  const id = buildId(root);
  if (!id || !pending || pending.fingerprint !== buildFingerprint(root))
    throw new Error("Build output is incomplete or source files changed during the build. Run the launcher again.");
  save(root, "production.json", { fingerprint: pending.fingerprint, id });
  rmSync(join(root, cache, "pending.json"), { force: true });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [kind, action] = process.argv.slice(2);
  try {
    const root = process.cwd();
    if (kind === "dependencies" && action === "check") process.exitCode = dependenciesReady(root) ? 0 : 1;
    else if (kind === "build" && action === "check") process.exitCode = buildReady(root) ? 0 : 1;
    else if (kind === "build" && action === "prepare") prepareBuild(root);
    else if (kind === "build" && action === "mark") markBuild(root);
    else throw new Error("Usage: launcher-state.mjs dependencies check | build check/prepare/mark");
  } catch (error) { console.error(`[ERROR] ${error.message}`); process.exitCode = 1; }
}
