import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

export async function checkDashboards({
  login,
  prisma,
  newDonation,
  jsonResult,
  issue,
  base,
}) {
  const out = ".local-postgres/dashboard-recovery";
  await mkdir(out, { recursive: true });
  const cookies = {};
  for (const role of ["DONOR", "NGO", "VOLUNTEER", "ADMIN"])
    cookies[role] = (await login(role)).cookie;
  await prisma.address.updateMany({
    where: { ownerId: "test-NGO" },
    data: { latitude: 23.795, longitude: 90.421 },
  });
  const post = async (title, latitude, longitude, sampleImageId) => {
    await prisma.address.updateMany({
      where: { ownerId: "test-DONOR" },
      data: { latitude, longitude },
    });
    const result = await newDonation(cookies.DONOR, { title, sampleImageId });
    assert.equal(result.response.status, 201, JSON.stringify(result.body));
    return result.body.donation;
  };
  const reserve = async (food) =>
    (
      await jsonResult(
        "/api/claims",
        { cookie: cookies.NGO, method: "POST", body: { donationId: food.id } },
        201,
      )
    ).claim;
  await post("Vegetable khichuri", 23.791, 90.41, "packed-meals");
  await post("Chicken & rice", 23.793, 90.445, "meal-trays");
  await post("Lunch boxes", 23.78, 90.414, "packed-meals");
  const waiting = await reserve(
    await post("Family meal trays", 23.77, 90.41, "meal-trays"),
  );
  const mission = await reserve(
    await post("Chicken biryani", 23.781, 90.427, "packed-meals"),
  );
  await jsonResult("/api/dispatches", {
    cookie: cookies.VOLUNTEER,
    method: "POST",
    body: { claimId: mission.id },
  });
  const browser = await chromium.launch({
    headless: true,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  });
  const errors = [];
  try {
    for (const [role, marker] of Object.entries({
      DONOR: "donor-active-donation",
      NGO: "nearby-food",
      VOLUNTEER: "rider-mission-focus",
      ADMIN: "operations-queue",
    })) {
      const context = await browser.newContext({
        baseURL: base,
        viewport: { width: 1440, height: 960 },
        timezoneId: "Asia/Dhaka",
      });
      await context.addInitScript(() =>
        localStorage.setItem("sharebite_preferred_lang", "en"),
      );
      const [name, value] = cookies[role].split("=");
      await context.addCookies([
        { name, value, url: base, httpOnly: true, sameSite: "Lax" },
      ]);
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto("/" + role.toLowerCase() + "/dashboard", {
        waitUntil: "networkidle",
      });
      const view = page.getByTestId(marker);
      await view.waitFor();
      for (const width of [1440, 390, 320, 768]) {
        await page.setViewportSize({ width, height: width >= 768 ? 960 : 844 });
        await page.waitForTimeout(400);
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
          role + " overflow " + width,
        );
        if (role === "VOLUNTEER" && width < 768) {
          const action = await view
            .locator(
              'a[href^="/volunteer/missions/"]:not([href$="report-issue"])',
            )
            .first()
            .boundingBox();
          const dock = await page
            .locator("[data-primary-action]")
            .first()
            .boundingBox();
          assert.ok(
            action && dock && action.y + action.height < dock.y,
            JSON.stringify({ action, dock }),
          );
        }
        if (width === 1440 || width === 390)
          await page.screenshot({
            path: out + "/" + role + "-" + width + ".png",
          });
        if (role === "NGO" && width === 390) {
          await view.getByRole("button", { name: "Map", exact: true }).click();
          await view.locator(".leaflet-container").waitFor();
          await view.getByRole("button", { name: "List", exact: true }).click();
          await view.getByText("Lunch boxes", { exact: true }).waitFor();
        }
      }
      await page.setViewportSize({ width: 390, height: 844 });
      if (role === "DONOR") {
        await page.getByRole("link", { name: "Donate again" }).first().click();
        await page.locator('input[name="title"]').waitFor();
        assert.equal(
          await page.locator('input[name="title"]').inputValue(),
          "Chicken biryani",
        );
      }
      if (role === "NGO") {
        await page.goto("/ngo/claims/" + waiting.id, {
          waitUntil: "networkidle",
        });
        await page.getByText("No rider available?", { exact: true }).click();
        await page
          .getByRole("button", { name: "I will collect this food" })
          .click();
        const input = page.getByLabel("Donor’s six-digit code");
        await input.waitFor();
        await input.fill(
          await issue({ donor: cookies.DONOR, claim: waiting }, "PICKUP"),
        );
        await page
          .getByRole("button", { name: "Verify pickup", exact: true })
          .click();
        await page
          .getByRole("button", { name: "Food arrived at our NGO" })
          .click();
        await page
          .getByRole("link", { name: "Record delivery receipt", exact: true })
          .first()
          .waitFor();
      }
      if (role === "VOLUNTEER")
        assert.equal(await view.locator('a[href^="tel:"]').count(), 1);
      if (role === "ADMIN") await view.getByRole("button").first().click();
      await context.close();
      console.log("Dashboard checks passed", role);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
