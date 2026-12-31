import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { adminFixtures } from "./admin.integration.mjs";
import { goDonationStep, prepareDonationPhotos } from "./donation-browser.mjs";

export async function pageLayoutChecks(h) {
  const { base, prisma, login, newDonation, jsonResult } = h;
  const out = ".local-postgres/page-layouts";
  await mkdir(out, { recursive: true });
  const donor = (await login()).cookie,
    ngo = (await login("NGO")).cookie;
  const admin = (await login("ADMIN")).cookie,
    rider = (await login("VOLUNTEER")).cookie;
  await prisma.address.updateMany({
    where: { ownerId: "test-DONOR" },
    data: { latitude: 23.781427, longitude: 90.421236 },
  });
  await prisma.address.updateMany({
    where: { ownerId: "test-NGO" },
    data: { latitude: 23.796178, longitude: 90.434659 },
  });
  const open = (await newDonation(donor, { title: "Vegetable khichuri", sampleImageId: "packed-meals" }))
    .body.donation;
  const offer = (await newDonation(donor, { title: "Chicken biryani", sampleImageId: "meal-trays" }))
    .body.donation;
  const { claim } = await jsonResult(
    "/api/claims",
    { method: "POST", cookie: ngo, body: { donationId: offer.id } },
    201,
  );
  const jobs = await jsonResult("/api/dispatches", { cookie: rider });
  const preview = jobs.dispatches.find((item) => item.claimId === claim.id);
  assert.ok(preview);
  assert.equal(preview.urgency, "critical");
  assert.equal(open.priority, "URGENT");
  assert.equal(preview.donorPhone, "");
  assert.equal(preview.ngoPhone, "");
  assert.deepEqual(preview.pickupAreaPin, { latitude: 23.78, longitude: 90.42 });
  const trip = await h.assignedRescue();
  const receipt = await h.deliveredRescue();
  const distribution = await h.deliveredRescue();
  await h.saveReceipt(distribution);
  await Promise.all(
    [
      [trip, "Rice and vegetables", "packed-meals"],
      [receipt, "Community lunch trays", "meal-trays"],
      [distribution, "Packed rice meals", "packed-meals"],
    ].map(([rescue, title, sampleImageId]) =>
      prisma.donation.update({
        where: { id: rescue.donation.id },
        data: { title, sampleImageId },
      }),
    ),
  );
  assert.deepEqual(preview.deliveryAreaPin, { latitude: 23.8, longitude: 90.43 });
  await adminFixtures(h, "layouts");

  const browser = await chromium.launch({
    headless: true,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  });
  const issues = [],
    screens = [];
  async function openPage(cookie) {
    const context = await browser.newContext({
      baseURL: base,
      viewport: { width: 1440, height: 960 },
      timezoneId: "Asia/Dhaka",
    });
    const [name, value] = cookie.split("=");
    await context.addCookies([{ name, value, url: base, httpOnly: true, sameSite: "Lax" }]);
    await context.addInitScript(() => localStorage.setItem("sharebite_preferred_lang", "en"));
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on("pageerror", (error) => issues.push(error.message));
    return page;
  }
  async function visit(page, path, selector) {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await page.locator(selector).first().waitFor();
  }
  async function check(page, key) {
    for (const language of ["en", "bn"]) {
      if (language === "bn") {
        await page.getByRole("button", { name: "বাংলা", exact: true }).click();
      }
      await page.locator('html[lang="' + language + '"]').waitFor();
      for (const [width, height] of [
        [1440, 960],
        [390, 844],
        [320, 700],
      ]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(async () => {
          window.scrollTo(0, 0);
          await document.fonts.ready;
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        });
        await page.waitForTimeout(230);
        // The fixture has a 60-minute safety limit but a 30-minute pickup window.
        if (["03-waiting", "05-find", "10-trip", "15-rescues"].includes(key)) {
          const meter = page.locator('[data-urgency="critical"] [role="meter"][aria-valuenow="95"]').first();
          await meter.waitFor({ timeout: 8000 });
          assert.ok((await meter.boundingBox()).width > 0, key + " shows live pickup urgency");
        }
        const { scroll, zoom } = await page.evaluate(() => ({
          scroll: document.documentElement.scrollWidth,
          zoom: Number(getComputedStyle(document.documentElement).zoom),
        }));
        assert.equal(zoom, width < 768 ? 0.8 : 1, key + " preserves the compact mobile scale");
        if (scroll > width + 1) issues.push({ key, width, language, scroll });
        if (key === "09-jobs" && width === 390 && language === "en") {
          const toggle = page.getByTestId("demo-role-toggle");
          if (await toggle.isVisible()) {
            const box = await toggle.boundingBox();
            assert.ok(box.y + box.height < 130, "Keep the demo switch in the mobile header");
            await toggle.click();
            await page.getByRole("group", { name: "Demo roles", exact: true }).waitFor();
            await page.keyboard.press("Escape");
            assert.equal(await toggle.getAttribute("aria-expanded"), "false");
          }
        }
        if (key === "01-review") {
          const publish = await page.locator('form button[type="submit"]').boundingBox();
          const toggle = page.getByTestId("demo-role-toggle");
          const demo = (await toggle.isVisible()) ? await toggle.boundingBox() : null;
          assert.ok(
            publish &&
              (!demo ||
                demo.y + demo.height <= publish.y ||
                demo.x >= publish.x + publish.width ||
                demo.y >= publish.y + publish.height),
            "Demo switch must clear the publish button",
          );
        }
        await page.screenshot({
          path: out + "/" + key + "-" + width + (language === "bn" ? "-bn" : "") + ".png",
          animations: "disabled",
        });
        if (["04-tracking", "09-jobs", "10-trip"].includes(key)) {
          const expand = page.getByTestId("expand-map").first();
          if (width === 1440) {
            assert.equal(await expand.isVisible(), false, "Desktop keeps its existing map layout");
          } else {
            const inline = await page.getByTestId("location-map").first().boundingBox();
            assert.ok(inline && inline.height >= 200, key + " mobile map is large enough to read");
            await expand.click();
            const dialog = page.getByTestId("expanded-map").filter({ visible: true });
            await dialog.locator(".leaflet-container").waitFor();
            const full = await dialog.getByTestId("location-map").boundingBox();
            assert.ok(full.width >= width - 4 && full.height >= height * 0.8, "Map fills the viewport " + JSON.stringify({width,height,full}));
            if (width === 320) await page.keyboard.press("Escape");
            else await dialog.locator("button").first().click();
            await dialog.waitFor({ state: "hidden" });
            assert.equal(await expand.isVisible(), true);
          }
        }
        screens.push({ key, width, language, scroll });
      }
      await page.setViewportSize({ width: 1440, height: 960 });
    }
    await page.getByRole("button", { name: "EN", exact: true }).click();
    await page.locator('html[lang="en"]').waitFor();
    console.log("Checked", key);
  }
  try {
    const d = await openPage(donor);
    await visit(d, "/donor/donations/new", "form[data-wizard-step]");
    await d.getByTestId("donation-next").waitFor();
    await d.waitForFunction(() => !document.querySelector('[data-testid="donation-next"]')?.disabled);
    await prepareDonationPhotos(d);
    await d.getByTestId("sample-image-picker").locator("summary").click();
    await d.getByRole("button", { name: "Use sample image: Packed meals", exact: true }).click();
    await goDonationStep(d, 5);
    assert.equal(await d.locator("form input[type=checkbox]").count(), 7);
    await check(d, "01-review");
    await visit(d, "/donor/donations", '[data-testid="donation-journal"]');
    await check(d, "02-journal");
    await visit(d, "/donor/donations/" + open.id, '[data-testid="ngo-search"]');
    await check(d, "03-waiting");
    // A reserved donation has a pending dispatch, not an assigned route.
    await visit(d, "/donor/donations/" + offer.id + "/tracking", '[data-testid="rider-search"]');
    for (const width of [1247, 390]) {
      await d.setViewportSize({ width, height: 844 });
      await d.evaluate(() => document.fonts.ready);
      const quick = d.getByTestId("demo-role-toggle");
      if (await quick.isVisible()) {
        const host = width >= 1024 ? "#tracking-desktop-switch" : "#portal-mobile-identity";
        await d.locator(host).getByTestId("demo-role-toggle").waitFor();
        await quick.click();
        await d.keyboard.press("Escape");
      }
      assert.equal(await d.getByTestId("location-map").count(), 0);
      assert.equal(await d.getByTestId("rescue-next-action").count(), 0);
      assert.equal(await d.locator("a[href*='report-issue']").count(), 1);
      await d.evaluate(() => Object.defineProperty(navigator, "clipboard", {
        configurable: true, value: { writeText: async id => { window.copiedReference = id; } },
      }));
      await d.getByRole("button", { name: "Copy donation reference" }).click();
      assert.equal(await d.evaluate(() => window.copiedReference), offer.id);
      await d.getByRole("button", { name: /^Mission chat/ }).click();
      await d.getByRole("dialog", { name: "Mission chat" }).waitFor();
      await d.keyboard.press("Escape");
      await d.getByRole("dialog", { name: "Mission chat" }).waitFor({ state: "hidden" });
      await d.evaluate(() => window.scrollTo({top: 0, behavior: "instant"}));
      await d.screenshot({ path: out + "/tracking-reserved-" + width + ".png", animations: "disabled" });
    }
    await d.setViewportSize({width:1440, height:960});
    await visit(d, "/donor/donations/" + trip.donation.id + "/tracking", '[data-view="tracking"]');
    await check(d, "04-tracking");
    await d.context().close();

    const n = await openPage(ngo);
    await visit(n, "/ngo/discover", '[data-testid="discovery-card"]');
    await check(n, "05-find");
    await visit(n, "/ngo/claims/" + claim.id, '[data-testid="pickup-options"]');
    await n.getByTestId("pickup-options").locator("summary").click();
    await check(n, "06-claim");
    await visit(n, "/ngo/claims/" + receipt.claim.id + "/confirm-delivery", '[name="actualQuantity"]');
    const quantity = n.locator('[name="actualQuantity"]');
    const original = Number(await quantity.inputValue());
    await n.getByRole("button", { name: "Decrease quantity", exact: true }).click();
    assert.equal(Number(await quantity.inputValue()), original - 1);
    await n.getByRole("button", { name: "Increase quantity", exact: true }).click();
    assert.equal(Number(await quantity.inputValue()), original);
    await check(n, "07-receipt");
    await visit(
      n,
      "/ngo/claims/" + distribution.claim.id + "/distribution",
      '[name="mealsDistributed"]',
    );
    await n.locator('[name="mealsDistributed"]').fill("18");
    await n.locator('[name="beneficiariesServed"]').fill("16");
    await check(n, "08-distribution");
    await n.context().close();

    const jobsPage = await openPage(rider);
    await visit(jobsPage, "/volunteer/dispatches", '[data-testid="delivery-board"]');
    await check(jobsPage, "09-jobs");
    await jobsPage.context().close();
    const r = await openPage(trip.volunteer);
    const path = "/volunteer/missions/mission-" + trip.claim.id;
    await visit(r, path, '[data-testid="rider-current-task"]');
    await r.getByRole("button", { name: "Start pickup trip", exact: true }).click();
    const arrived = r.getByRole("button", { name: "I have arrived at pickup", exact: true });
    await arrived.waitFor();
    await check(r, "10-trip");
    await arrived.click();
    await r.getByTestId("mission-handover").waitFor();
    await check(r, "11-verify");
    await visit(r, path + "/report-issue", '[data-testid="incident-layout"]');
    await check(r, "12-incident");
    await r.context().close();

    const a = await openPage(admin);
    await visit(a, "/admin/verifications", "main tbody tr");
    await a.locator("main tbody button").first().click();
    await a.getByRole("dialog").getByRole("heading", { level: 3 }).first().waitFor();
    await check(a, "13-verification");
    await visit(a, "/admin/users", "main tbody tr");
    await check(a, "14-users");
    await visit(a, "/admin/rescues", '[data-testid="rescue-board"]');
    await a.getByText("Vegetable khichuri", { exact: true }).first().waitFor();
    await check(a, "15-rescues");
    await visit(a, "/admin/reports", "main tbody tr");
    await a.locator("main tbody button").first().click();
    await a.getByRole("dialog").getByRole("heading", { level: 3 }).first().waitFor();
    await check(a, "16-reports");
    assert.equal(screens.length, 96);
    assert.deepEqual(issues, []);
  } finally {
    await writeFile(out + "/results.json", JSON.stringify({ screens, issues }, null, 2));
    await browser.close();
  }
}
