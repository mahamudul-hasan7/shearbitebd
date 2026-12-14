import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import { PrismaClient } from "@prisma/client";
import { loadDatabaseEnv } from "./database-env.mjs";
import { uiLabel } from "../tests/ui-labels.mjs";
loadDatabaseEnv();
const db = new PrismaClient();
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
const artifacts = ".local-postgres/presentation-checks";
await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || (process.platform === "linux" ? "/usr/bin/chromium" : undefined), channel: process.env.PLAYWRIGHT_CHANNEL });
let ordinary;
const errors = [];
try {
  ordinary = await db.user.create({ data: { email: `presentation-check-${randomUUID()}@example.invalid`, password: "PresentationTestOnly!42", displayName: "Ordinary presentation test user", role: "DONOR", donorProfile: { create: { verificationStatus: "VERIFIED" } }, addresses: { create: { label: "Test pickup", addressLine: "Browser test pickup", area: "Dhaka" } } }, include: { donorProfile: true, addresses: true } });
  const now = new Date();
  await db.donation.create({ data: { donorProfileId: ordinary.donorProfile.id, pickupAddressId: ordinary.addresses[0].id, title: "Ordinary browser test post", description: "Temporary test record", category: "COOKED_MEAL", quantityValue: 10, estimatedMeals: 10, preparationTime: now, safePickupDeadline: new Date(now.getTime()+3600000), windowStart: now, windowEnd: new Date(now.getTime()+3600000), contactName: ordinary.displayName, contactPhone: "01700000000", approximateArea: "Dhaka", sampleImageId: "packed-meals" } });
  for (const width of [320, 1440]) {
    for (const [role, email, path] of [["donor", "donor@sharebite.demo", "/donor/dashboard"], ["ngo", "ngo@sharebite.demo", "/ngo/dashboard"], ["rider", "volunteer@sharebite.demo", "/volunteer/dashboard"], ["admin", "admin", "/admin/dashboard"], ["ordinary", ordinary.email, "/donor/dashboard"]]) {
      const context = await browser.newContext({ baseURL: base, viewport: { width, height: 900 } });
      await context.addInitScript(() => localStorage.setItem("sharebite_preferred_lang", "en"));
      const password = role === "admin" ? "admin123" : role === "ordinary" ? "PresentationTestOnly!42" : "Demo1234";
      const page = await context.newPage();
      page.on("pageerror", error => errors.push(`${role}/${width}: ${error.message}`));
      if (["donor", "ngo", "rider"].includes(role)) {
        await page.goto("/login", { waitUntil: "domcontentloaded" });
        const label = role === "donor" ? "Donor" : role === "ngo" ? "NGO" : "Rider";
        await page.getByRole("button", { name: uiLabel(label, "en"), exact: true }).click();
        assert.equal(await page.locator("#login-email").inputValue(), email);
        assert.equal(await page.locator("#login-password").inputValue(), password);
        const login = page.waitForResponse(response => response.url().endsWith("/api/auth/login") && response.request().method() === "POST");
        await page.getByRole("button", { name: uiLabel("Sign in", "en"), exact: true }).click();
        assert.equal((await login).status(), 200, `Quick demo login ${role}`);
        await page.waitForURL(`**${path}`);
      } else {
        const login = await context.request.post("/api/auth/login", { headers: { Origin: base }, data: { email, password, remember: false } });
        assert.equal(login.status(), 200, `Login ${role}`);
        await page.goto(path, { waitUntil: "domcontentloaded" });
      }
      if (role === "admin") {
        await page.getByText(uiLabel("These totals include demonstration records, not only real activity.", "en"), { exact: false }).waitFor();
        const overview = await (await context.request.get("/api/admin/overview")).json();
        assert.equal(overview.demoRecords ?? overview.data?.demoRecords ?? overview.overview?.demoRecords, 7);
      } else {
        const menu = page.getByRole("button", { name: uiLabel("Open account menu", "en"), exact: true });
        await menu.waitFor();
        if (role === "ordinary") {
          await page.getByText("Ordinary browser test post", { exact: true }).first().waitFor();
          assert.equal(await page.locator('[data-demo="true"]').count(), 0, "Ordinary accounts and sample-photo posts are not labelled DEMO");
        } else {
          if (role !== "rider") await page.locator('[data-demo="true"]').first().waitFor();
          if (role === "rider") {
            await page.getByTestId("rider-impact").waitFor();
            const missions = await (await context.request.get("/api/missions")).json();
            assert.equal(missions.activeMission, null, "Fresh demo riders must choose their own mission");
            const jobs = await (await context.request.get("/api/dispatches")).json();
            assert.ok(jobs.dispatches.some(item => item.isDemo && item.foodType === "Community Khichuri Boxes"));
            assert.ok(missions.completedHistory.every(item => item.isDemo));
          } else {
            const posts = await (await context.request.get("/api/donations")).json();
            assert.equal(posts.donations.filter(post => post.isDemo).length, 7);
            assert.ok(posts.donations.some(post => post.isDemo && post.title === "Campus Lunch Packs" && post.status === "AVAILABLE"));
          }
        }
        await menu.click();
        const popover = page.getByRole("dialog", { name: uiLabel("User Account Settings", "en"), exact: true });
        await popover.waitFor();
        assert.equal(await popover.locator('[data-demo="true"]').count(), 0);
        await page.keyboard.press("Escape");
        await popover.waitFor({ state: "hidden" });
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `No horizontal overflow: ${role}/${width}`);
      await page.screenshot({ path: `${artifacts}/${role}-${width}.png` });
      console.log(`Passed DEMO labels and login: ${role} at ${width}px`);
      if (["donor", "ngo", "rider"].includes(role)) {
        const list = role === "donor" ? "/donor/donations" : role === "ngo" ? "/ngo/discover" : "/volunteer/dispatches";
        const title = role === "rider" ? "Community Khichuri Boxes" : "Fresh Banquet Meal Trays";
        await page.goto(list, { waitUntil: "domcontentloaded" });
        await page.getByText(title, { exact: false }).first().waitFor();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `No sample-list overflow: ${role}/${width}`);
        await page.screenshot({ path: `${artifacts}/${role}-posts-${width}.png` });
        console.log(`Visible sample post: ${role} / ${title}`);
      }
      if (role === "donor" && width === 1440) {
        await page.goto("/donor/donations/don_showcase_dist_1/tracking", { waitUntil: "domcontentloaded" });
        await page.getByText("DEMO — simulated distribution. The attached image is an illustrative sample, not evidence of a real event.", { exact: true }).waitFor();
        const image = page.getByTestId("distribution-evidence").locator('img[src*="/api/photos/"]').first();
        await image.waitFor();
        assert.equal((await context.request.get(await image.getAttribute("src"))).status(), 200, "Donor can view the sample distribution image");
      }
      await context.close();
    }
  }
  assert.deepEqual(errors, []);
  console.log("Presentation browser checks passed for four roles plus ordinary user on mobile and desktop.");
} catch (error) { console.error(error.message); throw error; } finally {
  await browser.close();
  if (ordinary) {
    await db.donation.deleteMany({ where: { donorProfileId: ordinary.donorProfile.id } });
    await db.user.delete({ where: { id: ordinary.id } });
  }
  await db.$disconnect();
}
