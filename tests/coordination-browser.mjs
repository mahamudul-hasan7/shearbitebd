import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { uiName } from "./ui-labels.mjs";
export async function runCoordinationBrowserChecks({
  base,
  prisma,
  request,
  login,
  assignedRescue,
  issue,
  reportIncident,
}) {
  const artifacts = ".local-postgres/coordination-browser";
  await mkdir(artifacts, { recursive: true });
  for (const role of ["DONOR", "NGO"]) {
    const cookie = (await login(role)).cookie;
    const profile = await (await request("/api/profile", { cookie })).json();
    const point =
      role === "DONOR"
        ? { latitude: 23.781234, longitude: 90.421234 }
        : { latitude: 23.79, longitude: 90.42 };
    assert.equal(
      (
        await request("/api/profile", {
          cookie,
          method: "POST",
          body: {
            action: "setCoordinates",
            id: profile.addresses[0].id,
            input: { coordinates: point },
          },
        })
      ).status,
      200,
    );
  }
  const rescue = await assignedRescue();
  await prisma.donation.update({
    where: { id: rescue.donation.id },
    data: { sampleImageId: rescue.donation.sampleImageId || "meal-trays", windowEnd:new Date(Date.now()+240000) },
  });
  const browser = await chromium.launch({
    headless: true,
    args: process.env.RUN_LAN_BROWSER === "1" ? ["--proxy-server=direct://", "--proxy-bypass-list=*"] : [],
    ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
      : { channel: process.env.PLAYWRIGHT_CHANNEL || undefined }),
  });
  const pages = {},
    errors = [],
    layouts = [];
  const paths = {
    donor: `/donor/donations/${rescue.donation.id}/tracking`,
    ngo: `/ngo/claims/${rescue.claim.id}`,
    volunteer: `/volunteer/missions/mission-${rescue.claim.id}`,
  };
  async function phase(page, id, state = "active") {
    await page
      .locator(
        `[data-testid="rescue-progress"][data-phase="${id}"][data-state="${state}"]`,
      )
      .waitFor({ timeout: 16000 });
  }
  try {
    for (const role of ["donor", "ngo", "volunteer"]) {
      const context = await browser.newContext({
        baseURL: base,
        viewport: { width: 390, height: 1000 },
        timezoneId: "Asia/Dhaka",
      });
      await context.addInitScript(() => {
        if (!localStorage.getItem("sharebite_preferred_lang"))
          localStorage.setItem("sharebite_preferred_lang", "en");
      });
      const [name, value] = rescue[role].split("=");
      await context.addCookies([
        { name, value, url: base, httpOnly: true, sameSite: "Lax" },
      ]);
      const page = await context.newPage();
      pages[role] = page;
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`/${role}/dashboard`, { waitUntil: "domcontentloaded" });
      const summary = page.getByTestId("rescue-stage-summary");
      if (role === "ngo") {
        await page.getByTestId("ngo-active-work").getByText("Rider assigned", {exact:true}).waitFor();
        assert.equal(await summary.getAttribute("aria-label"), "Rider assigned");
        assert.equal(await summary.locator("li").count(), 6);
        assert.equal(await summary.locator('li:nth-child(3)[aria-current="step"]').innerText(), "Rider");
      } else {
        // The rider card includes a desktop-only prefix in its DOM. Check the mobile text as rendered.
        await summary.getByText("Rider assigned").waitFor();
        assert.equal((await summary.locator("strong").innerText()).trim(), "Rider assigned");
        assert.equal(await summary.getAttribute("data-phase"), "rider");
        assert.match(await summary.innerText(), /Step 3 of 6/);
      }
      const action = page.getByRole("link", { name: {
        donor: "Open pickup handover", ngo: "Follow the pickup", volunteer: "Open pickup mission",
      }[role], exact: true });
      assert.equal(await action.getAttribute("href"), paths[role]);
      await action.click();
      await page.waitForURL(base + paths[role]);
      await page.getByTestId(role === "donor" ? "handover-owner" : "rescue-next-action").waitFor();
      const header = page.getByRole("banner");
      const headerBefore = await header.boundingBox();
      const title = `Pickup update for ${role}`;
      await prisma.notification.create({ data: {
        userId: role === "volunteer" ? rescue.volunteerUser.id : `test-${role.toUpperCase()}`,
        type: "PICKUP", title, message: "The collection point has changed.", href: paths[role],
      } });
      await page.evaluate(() => window.dispatchEvent(new Event("sharebite:notification")));
      const notice = header.getByRole("complementary", { name: "New notification" });
      await notice.getByRole("heading", { name: title }).waitFor();
      assert.equal(await notice.getByRole("link", { name: title }).getAttribute("href"), paths[role]);
      const headerAfter = await header.boundingBox(), noticeBox = await notice.boundingBox();
      assert.equal(headerAfter.height, headerBefore.height, "Receiving a notice must not push page actions down");
      assert.ok(noticeBox.y + noticeBox.height <= headerAfter.y + headerAfter.height + 1);
      await page.getByRole("button", { name: "Refresh", exact: true }).click({ timeout: 3000 });
      const taskControl = role === "ngo"
        ? page.getByText("Map & saved handover locations", { exact: true })
        : page.getByRole("button", { name: role === "donor" ? uiName("Generate six-digit code") : "Start pickup trip", exact: true });
      await taskControl.click({ trial: true, timeout: 3000 });
      await page.screenshot({ path: `${artifacts}/${role}-mobile-notice.png` });
      await notice.getByRole("button", { name: "Close notification" }).click();
      await notice.waitFor({ state: "hidden" });
      if (role === "donor") assert.equal(await page.getByTestId("rescue-next-action").count(), 0);
      const map = page.getByTestId("rescue-journey-map");
      // Once a rider is assigned, all three participants see the map immediately.
      await map.locator("details[open]").first().waitFor();
      await map.locator("summary").first().click();
      await page.getByTestId("location-map").waitFor({state:"detached"});
      assert.equal(await page.getByTestId("location-map").count(), 0, "Closed rescue maps must not mount or request tiles");
      if (process.env.RUN_LAN_BROWSER === "1") {
        await page.route("https://tile.openstreetmap.org/**", route => route.abort());
        await page.getByText("Map & saved handover locations", { exact: true }).click();
        await page.getByTestId("location-map").waitFor();
        await page.getByRole("status").filter({ hasText: "Map tiles could not load" }).waitFor();
        await page.getByText("Map & saved handover locations", { exact: true }).click();
        await page.getByTestId("location-map").waitFor({ state: "detached" });
      }
    }
    const { donor, ngo, volunteer: rider } = pages;
    if (await rider.evaluate(() => window.isSecureContext)) {
      await rider.context().grantPermissions(["geolocation"], { origin: base });
      await rider.context().setGeolocation({ latitude: 23.78, longitude: 90.42 });
      const mapControl = page => page.getByText("Map & saved handover locations", { exact: true });
      await Promise.all([rider, donor, ngo].map(page => mapControl(page).click()));
      await rider.getByText("Location sharing",{exact:true}).click();
      const expectViewerState = async live => {
        for (const page of [donor, ngo]) {
          await page.locator(`[data-testid="live-rider-gps-banner"][data-live="${live}"]`)
            .getByText(live ? "Live rider GPS active" : "Last known rider location", { exact: false }).waitFor();
        }
      };
      await rider.getByTestId("send-gps-pin").click();
      await expectViewerState(false);
      await rider.getByTestId("toggle-live-gps").click();
      await expectViewerState(true);
      await rider.getByTestId("toggle-live-gps").click();
      await expectViewerState(false);
      await rider.getByTestId("toggle-live-gps").click();
      await expectViewerState(true);
      await prisma.claim.update({ where: { id: rescue.claim.id }, data: { volunteerLocationAt: new Date(Date.now() - 3600_000) } });
      await expectViewerState(false);
      await donor.getByTestId("live-rider-gps-banner").getByText("1 hour ago").waitFor();
      assert.doesNotMatch(await donor.getByTestId("live-rider-gps-banner").innerText(), /ETA ~/);
      await rider.getByTestId("toggle-live-gps").click();
      await Promise.all([rider, donor, ngo].map(page => mapControl(page).click()));
    } else {
      const disclosure = rider.getByTestId("rescue-journey-map").locator("summary").first();
      await disclosure.click();
      await rider.getByText("Location sharing", { exact: true }).click();
      await rider.getByTestId("gps-unavailable").getByText(/HTTPS/).waitFor();
      assert.equal(await rider.getByTestId("toggle-live-gps").count(), 0);
      assert.equal(await rider.getByTestId("send-gps-pin").count(), 0);
      await disclosure.click();
    }
    for (const page of [rider,donor]) {
      await page.getByTestId("rescue-journey-map").locator("summary").first().click();
      await page.getByTestId("rescue-journey-map").locator("details[open]").first().waitFor();
    }
    assert.equal(
      await rider
        .getByLabel(uiName("Six-digit handover code"), { exact: true })
        .count(),
      0,
      "A travel stage must present its route action before OTP entry",
    );
    for (const language of ["en", "bn"])
      for (const width of [320, 390, 768, 1440])
        for (const role of ["donor", "ngo", "volunteer"]) {
          const page = pages[role];
          await page
            .getByRole("button", {
              name: language === "en" ? "EN" : "বাংলা",
              exact: true,
            })
            .click();
          await page.setViewportSize({ width, height: 1000 });
          await page.evaluate(() => document.fonts.ready);
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
            true,
            `${role} ${language} ${width}`,
          );
          assert.equal(
            await page.getByTestId("rescue-progress").locator("li").count(),
            6,
          );
          assert.equal(
            await page
              .getByTestId("rescue-progress")
              .getAttribute("data-phase"),
            "rider",
          );
          const journey = page.getByTestId("rescue-journey-layout");
          const actionBox = await journey.getByTestId(role === "donor" ? "handover-owner" : "rescue-next-action").boundingBox();
          const progress = journey.getByTestId("rescue-progress");
          const progressBox = await progress.boundingBox();
          const mapBox = await journey.getByTestId("rescue-journey-map").boundingBox();
          assert.ok(actionBox && progressBox && mapBox);
          if (width < 1024) {
            if (role==="ngo") assert.ok(actionBox.y<progressBox.y && progressBox.y<mapBox.y, "Claim action precedes progress and optional map");
            else if (role === "donor") assert.ok(progressBox.y < actionBox.y && actionBox.y < mapBox.y, "Donor sees progress and handover before the map");
            else assert.ok(mapBox.y<actionBox.y && actionBox.y<progressBox.y, "Tracking and travel show the route above the action and checkpoints");
            assert.equal(await progress.locator("li:visible").count(), 1, "Collapsed progress shows the current checkpoint");
          } else {
            if(role==="ngo") assert.ok(progressBox.x + progressBox.width <= actionBox.x && mapBox.y >= actionBox.y + actionBox.height, "Claim progress is next to the action and map");
            else if (role === "donor") assert.ok(progressBox.y < mapBox.y && mapBox.x + mapBox.width <= actionBox.x, "Donor progress and map sit beside the handover");
            else assert.ok(mapBox.x+mapBox.width<=actionBox.x && actionBox.y<progressBox.y, "Route sits beside current task and checkpoints");
            assert.equal(await progress.locator("li:visible").count(), 6, "Desktop shows all checkpoints");
          }
          if (width === 390 || width === 1440)
            await page.screenshot({
              path: `${artifacts}/${role}-${language}-${width}.png`,
              fullPage: true,
              animations: "disabled",
            });
          layouts.push({ role, language, width });
        }
    for (const page of Object.values(pages)) {
      await page.getByRole("button", { name: "EN", exact: true }).click();
      await page.setViewportSize({ width: 390, height: 1000 });
    }
    await rider
      .getByRole("button", { name: "Start pickup trip", exact: true })
      .evaluate((button) => {
        button.click();
        button.click();
      });
    await phase(rider, "rider");
    await rider.getByTestId("rescue-progress").getByRole("heading", { name: "Travelling to pickup", exact: true }).waitFor();
    await Promise.all([phase(donor, "rider"), phase(ngo, "rider")]);
    await rider
      .getByRole("button", { name: "I have arrived at pickup", exact: true })
      .click();
    await phase(rider, "rider");
    await rider.getByTestId("rescue-progress").getByRole("heading", { name: "At donor location", exact: true }).waitFor();
    await donor
      .getByRole("button", {
        name: uiName("Generate six-digit code"),
        exact: true,
      })
      .waitFor();
    await rider.getByTestId("mission-handover").waitFor();
    assert.equal(await rider.getByTestId("rescue-next-action").count(), 0, "The verification form is the rider’s only next action");
    const createHint = donor.getByText("The rider has arrived. Generate your pickup QR or code now.", { exact: true });
    await createHint.waitFor();
    await rider.getByRole("heading", { name: "Verify food pickup", exact: true }).waitFor();
    const pickupState = await (await request("/api/missions", { cookie: rescue.volunteer })).json();
    assert.equal(await rider.getByRole("link", { name: "Call the donor", exact: true }).getAttribute("href"), `tel:${pickupState.activeMission.donorPhone}`);
    let issues = 0;
    donor.on("request", (req) => {
      if (req.url() === base + "/api/handovers" && req.method() === "POST")
        issues++;
    });
    await donor
      .getByRole("button", {
        name: uiName("Generate six-digit code"),
        exact: true,
      })
      .evaluate((button) => {
        button.click();
        button.click();
      });
    const donorCode = donor.getByLabel(uiName("Six digit handover code"), {
      exact: true,
    });
    await donorCode.waitFor();
    await donor.getByText("Show the rider this QR or code as you hand over the food.", { exact: true }).waitFor();
    assert.equal(await createHint.count(), 0);
    const firstCode = await donorCode.textContent();
    const firstExpiry = (await prisma.handoverChallenge.findUniqueOrThrow({where:{claimId_kind:{claimId:rescue.claim.id,kind:"PICKUP"}}})).expiresAt.toISOString();
    assert.match(firstCode, /^\d{6}$/);
    assert.equal(issues, 1);
    // Another issuer tab replaces the code after the server cooldown. The original
    // tab must hide its old code even when expiry is clipped to the same deadline.
    await prisma.handoverChallenge.update({
      where: { claimId_kind: { claimId: rescue.claim.id, kind: "PICKUP" } },
      data: { issuedAt: new Date(Date.now() - 61000) },
    });
    const replacement = await issue(rescue, "PICKUP");
    assert.notEqual(firstCode, replacement);
    assert.equal((await prisma.handoverChallenge.findUniqueOrThrow({where:{claimId_kind:{claimId:rescue.claim.id,kind:"PICKUP"}}})).expiresAt.toISOString(),firstExpiry,"A replacement with the same clipped expiry must still invalidate the visible old code");
    await donorCode.waitFor({ state: "hidden", timeout: 15000 });
    const input = rider.getByLabel(uiName("Six-digit handover code"), {
      exact: true,
    });
    await input.fill(replacement === "111111" ? "222222" : "111111");
    await rider
      .getByRole("button", { name: uiName("Confirm pickup"), exact: true })
      .click();
    await rider
      .getByRole("alert")
      .filter({ hasText: /Incorrect code/ })
      .waitFor();
    await phase(rider, "rider");
    await rider.getByTestId("rescue-progress").getByRole("heading", { name: "At donor location", exact: true }).waitFor();
    let verifies = 0;
    rider.on("request", (req) => {
      if (req.url() === base + "/api/handovers" && req.method() === "POST")
        verifies++;
    });
    await input.fill(replacement);
    await rider
      .getByRole("button", { name: uiName("Confirm pickup"), exact: true })
      .evaluate((button) => {
        button.click();
        button.click();
      });
    await phase(rider, "pickup");
    await Promise.all([phase(donor, "pickup"), phase(ngo, "pickup")]);
    await ngo.getByTestId("handover-owner").waitFor();
    assert.equal(await ngo.getByTestId("rescue-next-action").count(), 0, "Delivery code generation appears directly in the NGO action area");
    assert.equal(verifies, 1);
    assert.equal(await input.count(), 0);
    await rider
      .getByRole("button", { name: "Start delivery trip", exact: true })
      .click();
    await phase(rider, "pickup");
    await rider.getByTestId("rescue-progress").getByRole("heading", { name: "Travelling to NGO", exact: true }).waitFor();
    const missionResponse = await request("/api/missions", { cookie: rescue.volunteer });
    const routeState = await missionResponse.json();
    assert.equal(missionResponse.status, 200, routeState.error || "Load the rider's mission");
    assert.ok(routeState.activeMission, "Delivery requires an active rider mission");
    assert.equal(routeState.activeMission.dropoffCoordinates?.latitude, 23.79, "The claimed NGO destination must remain available during delivery");
    assert.equal(await rider.getByRole("link", { name: "Call the receiving NGO", exact: true }).getAttribute("href"), `tel:${routeState.activeMission.ngoPhone}`);
    await rider.screenshot({ path: artifacts + "/delivery-route.png", fullPage: true });
    const navigate = rider.getByRole("link", {
      name: "Navigate to NGO",
      exact: true,
    });
    assert.ok(
      (await navigate.getAttribute("href")).includes("destination=23.79"),
    );
    await ngo
      .getByRole("button", {
        name: uiName("Generate six-digit code"),
        exact: true,
      })
      .click();
    const ngoCode = ngo.getByLabel(uiName("Six digit handover code"), {
      exact: true,
    });
    await ngoCode.waitFor();
    await ngo.getByText("Show the rider this QR or code once you have received the food.", { exact: true }).waitFor();
    await rider.getByRole("button", { name: "I have arrived at the NGO", exact: true }).click();
    const deliveryCode = await ngoCode.textContent();
    await input.fill(deliveryCode);
    await rider
      .getByRole("button", { name: uiName("Confirm delivery"), exact: true })
      .click();
    await phase(rider, "delivery");
    await Promise.all([phase(donor, "delivery"), phase(ngo, "delivery")]);
    await donor.getByText("Once the NGO records distribution, you can see the results and any photos here.", { exact: true }).waitFor();
    await ngo.getByRole("heading", { name: "Confirm the quantity and condition of the food", exact: true }).waitFor();
    assert.equal(await rider.getByTestId("mission-handover").count(), 0);
    assert.equal(
      await ngo
        .getByTestId("rescue-next-action")
        .getByRole("link", {
          name: uiName("Record delivery receipt"),
          exact: true,
        })
        .count(),
      1,
    );
    assert.equal(
      await prisma.distributionRecord.count({
        where: { claimId: rescue.claim.id },
      }),
      0,
      "Delivery alone must not create impact",
    );
    await ngo
      .getByTestId("rescue-next-action")
      .getByRole("link", {
        name: uiName("Record delivery receipt"),
        exact: true,
      })
      .click();
    await ngo
      .getByRole("button", { name: uiName("Save receipt"), exact: true })
      .waitFor();
    await ngo
      .getByRole("button", { name: uiName("Save receipt"), exact: true })
      .click();
    await ngo
      .getByRole("heading", { name: uiName("Receipt saved"), exact: true })
      .waitFor();
    await ngo.goto(paths.ngo, { waitUntil: "domcontentloaded" });
    await ngo
      .getByTestId("rescue-next-action")
      .getByRole("link", { name: uiName("Record distribution"), exact: true })
      .click();
    await ngo.locator('[name="beneficiariesServed"]').fill("5");
    await ngo.locator('[name="mealsDistributed"]').fill("10");
    const profile = await (
      await request("/api/profile", { cookie: rescue.ngo })
    ).json();
    await ngo
      .locator('[name="addressId"]')
      .selectOption(profile.addresses[0].id);
    await ngo.locator('[name="beneficiaryConsentConfirmed"]').check();
    await ngo
      .getByRole("button", { name: uiName("Complete rescue"), exact: true })
      .click();
    await ngo
      .getByRole("heading", {
        name: uiName("Distribution recorded"),
        exact: true,
      })
      .waitFor();
    const record = await prisma.distributionRecord.findUniqueOrThrow({
      where: { claimId: rescue.claim.id },
    });
    assert.equal(record.mealsDistributed, 10);
    assert.equal(record.beneficiariesServed, 5);
    await ngo
      .getByRole("link", { name: uiName("Return to claim"), exact: true })
      .click();
    await Promise.all([
      phase(donor, "distributed", "complete"),
      phase(ngo, "distributed", "complete"),
    ]);
    await rider.reload({ waitUntil: "domcontentloaded" });
    await phase(rider, "distributed", "complete");
    await ngo.screenshot({
      path: `${artifacts}/ngo-distributed.png`,
      fullPage: true,
      animations: "disabled",
    });
    const dashboard = await ngo.context().newPage();
    await dashboard.goto("/ngo/dashboard", { waitUntil: "domcontentloaded" });
    const impact = dashboard.getByTestId("ngo-stats");
    await impact.waitFor();
    const totals = await prisma.distributionRecord.aggregate({
      where: { ngoProfileId: record.ngoProfileId },
      _sum: { mealsDistributed: true, beneficiariesServed: true },
    });
    assert.equal(await impact.locator('[data-stat="meals"] > p').first().textContent(), String(totals._sum.mealsDistributed));
    assert.equal(await impact.locator('[data-stat="people"] > p').first().textContent(), String(totals._sum.beneficiariesServed));
    console.log("Saved distribution and NGO dashboard agree:", totals._sum.mealsDistributed, "meals,", totals._sum.beneficiariesServed, "recipients.");
    await dashboard.screenshot({ path: `${artifacts}/ngo-confirmed-impact.png`, animations: "disabled" });
    await dashboard.close();
    const mapDisclosure=donor.getByTestId("rescue-journey-map").locator("details").first();
    if (!await mapDisclosure.evaluate(el=>el.open)) await mapDisclosure.locator("summary").first().click();
    await donor
      .getByRole("region", {
        name: uiName("Pickup and delivery map"),
        exact: true,
      })
      .waitFor();
    await donor.route("**/api/claims?*", (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: '{"error":"Temporary outage"}',
      }),
    );
    await donor
      .getByRole("button", { name: uiName("Refresh"), exact: true })
      .click();
    await donor
      .getByRole("alert")
      .filter({ hasText: "Showing saved tracking details" })
      .waitFor();
    assert.equal(
      await donor.getByTestId("rescue-progress").getAttribute("data-phase"),
      "distributed",
    );
    assert.equal(
      await donor.getByTestId("rescue-progress").getAttribute("data-motion"),
      "paused",
    );
    await donor.unroute("**/api/claims?*");
    await donor
      .getByRole("button", { name: uiName("Refresh"), exact: true })
      .click();
    await donor
      .locator('[data-testid="rescue-progress"][data-stale="false"]')
      .waitFor();
    const held = await assignedRescue();
    await reportIncident(held, held.ngo);
    await ngo.goto(`/ngo/claims/${held.claim.id}`, {
      waitUntil: "domcontentloaded",
    });
    await phase(ngo, "rider", "paused");
    assert.equal(
      await ngo
        .getByRole("button", {
          name: uiName("Generate six-digit code"),
          exact: true,
        })
        .count(),
      0,
    );
    assert.equal(
      await ngo.getByTestId("rescue-next-action").getByRole("link").count(),
      0,
    );
    await rider.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(
      await rider
        .getByTestId("rescue-progress")
        .evaluate((el) =>
          [...el.querySelectorAll("*")].some(
            (node) => getComputedStyle(node).animationName !== "none",
          ),
        ),
      false,
    );
    assert.equal(layouts.length, 24);
    assert.deepEqual(errors, []);
    console.log(
      "Coordination browser: 24 bilingual layouts; all three roles, real route actions, replacement-code hiding, OTP validation, duplicate protection, delivery receipt, actual distribution, stale recovery and incident hold passed.",
    );
  } catch (error) {
    for (const [role, page] of Object.entries(pages))
      if (!page.isClosed()) {
        await page
          .screenshot({
            path: `${artifacts}/failure-${role}.png`,
            fullPage: true,
          })
          .catch(() => {});
        await writeFile(
          `${artifacts}/failure-${role}.txt`,
          (await page.locator("body").innerText()) + "\n" + page.url(),
        ).catch(() => {});
      }
    throw error;
  } finally {
    await browser.close();
  }
}
