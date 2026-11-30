import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { buildReady, dependenciesReady, markBuild, prepareBuild } from "../scripts/launcher-state.mjs";

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "ShareBite launcher test "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function write(name, contents) {
    mkdirSync(join(root, name, ".."), { recursive: true });
    writeFileSync(join(root, name), typeof contents === "string" ? contents : JSON.stringify(contents));
  }
  const manifest = { dependencies: { example: "1.0.0" } };
  const dependency = { version: "1.0.0", integrity: "example-checksum" };
  write("package.json", manifest);
  write("package-lock.json", { packages: { "": manifest, "node_modules/example": dependency, "node_modules/other-platform": { version: "1", optional: true } } });
  write("node_modules/.package-lock.json", { packages: { "node_modules/example": dependency } });
  write("node_modules/example/package.json", { version: "1.0.0" });
  write("src/app/page.tsx", "initial page");
  write("public/photo.webp", "initial photograph");
  function output(id = "test-build-1") {
    write(".next/BUILD_ID", id);
    write(".next/required-server-files.json", {});
    write(".next/prerender-manifest.json", {});
    write(".next/server/app/page.js", "compiled");
  }
  function built() { prepareBuild(root); output(); markBuild(root); }
  return { root, write, output, built };
}

test("matching dependencies from an existing install are reused without a new marker", t => {
  const f = fixture(t);
  assert.equal(dependenciesReady(f.root), true);
  rmSync(join(f.root, "node_modules/example/package.json"));
  assert.equal(dependenciesReady(f.root), false, "An incomplete install needs repair");
});

test("new folders, changed lock versions, incompatible native packages and missing dev dependencies need install", t => {
  for (const change of [
    f => rmSync(join(f.root, "node_modules/.package-lock.json")),
    f => f.write("node_modules/example/package.json", { version: "0.9.0" }),
    f => f.write("node_modules/.package-lock.json", { packages: { "node_modules/example": { version: "0.9.0" } } }),
    f => f.write("node_modules/.package-lock.json", { packages: { "node_modules/example": { version: "1.0.0", integrity: "example-checksum", os: ["!" + process.platform] } } }),
    f => f.write("package.json", { dependencies: { example: "1.0.0" }, devDependencies: { newTool: "1.0.0" } }),
  ]) {
    const f = fixture(t); change(f); assert.equal(dependenciesReady(f.root), false);
  }
});

test("only a complete successful build is reusable; failed/interrupted rebuilding clears readiness", t => {
  const f = fixture(t);
  assert.equal(buildReady(f.root), false);
  prepareBuild(f.root);
  assert.throws(() => markBuild(f.root), /incomplete/);
  f.output(); markBuild(f.root);
  assert.equal(buildReady(f.root), true);
  prepareBuild(f.root);
  assert.equal(buildReady(f.root), false);
});

test("code, assets, config, environment and dependency edits invalidate the production build", t => {
  for (const [name, contents] of [
    ["src/app/page.tsx", "new page"], ["public/photo.webp", "new photograph"],
    ["next.config.ts", "new config"], [".env.local", "NEXT_PUBLIC_PROJECT=test"],
    ["package-lock.json", "changed lock"],
  ]) {
    const f = fixture(t); f.built(); f.write(name, contents);
    assert.equal(buildReady(f.root), false, name);
  }
});

test("generated Next.js types and runtime database data do not force a rebuild", t => {
  const f = fixture(t); f.built();
  f.write("next-env.d.ts", "generated types");
  f.write(".local-postgres/runtime.log", "server started");
  f.write("data/sessions.json", "new session");
  assert.equal(buildReady(f.root), true);
});

test("changed build outputs, missing outputs and source changes during compilation are rejected", t => {
  const f = fixture(t); f.built();
  f.output("different-build"); assert.equal(buildReady(f.root), false);
  f.built(); rmSync(join(f.root, ".next/prerender-manifest.json"));
  assert.equal(buildReady(f.root), false);
  prepareBuild(f.root); f.output(); f.write("src/app/page.tsx", "edited during compilation");
  assert.throws(() => markBuild(f.root), /source files changed/);
  assert.equal(buildReady(f.root), false);
});

test("deleting a public asset and changing shell NEXT_PUBLIC values invalidates the build", t => {
  const f = fixture(t); f.built();
  rmSync(join(f.root, "public/photo.webp")); assert.equal(buildReady(f.root), false);
  f.built(); const key = "NEXT_PUBLIC_SHAREBITE_LAUNCHER_TEST", previous = process.env[key];
  try { process.env[key] = "changed"; assert.equal(buildReady(f.root), false); }
  finally { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; }
});

test("corrupt cache metadata never bypasses missing build output", t => {
  const f = fixture(t);
  f.built();
  f.write("node_modules/.cache/sharebite-launcher/production.json", "invalid JSON");
  assert.equal(buildReady(f.root), false);
  f.built();
  rmSync(join(f.root, ".next/BUILD_ID"));
  f.write("node_modules/.cache/sharebite-launcher/production.json", { id: null });
  assert.equal(buildReady(f.root), false);
});
