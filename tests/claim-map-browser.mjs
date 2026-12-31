import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function checkClaimMap({
  base,
  prisma,
  login,
  newDonation,
  jsonResult,
  issue,
  assignedRescue,
}) {
  const donor = (await login()).cookie;
  const ngo = (await login("NGO")).cookie;
  for (const [role, latitude] of [
    ["DONOR", 23.78],
    ["NGO", 23.79],
  ]) {
    await prisma.address.updateMany({
      where: { ownerId: "test-" + role },
      data: { latitude, longitude: 90.42 },
    });
  }
  const trip = await assignedRescue();
  const donation = (await newDonation(donor)).body.donation;
  const { claim } = await jsonResult(
    "/api/claims",
    { cookie: ngo, method: "POST", body: { donationId: donation.id } },
    201,
  );
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  });
  try {
    const [name, value] = ngo.split("=");
    const page = await browser.newPage({
      baseURL: base,
      viewport: { width: 390, height: 844 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page
      .context()
      .addCookies([
        { name, value, url: base, httpOnly: true, sameSite: "Lax" },
      ]);
    await page.addInitScript(() =>
      localStorage.setItem("sharebite_preferred_lang", "en"),
    );
    page.setDefaultTimeout(10000);
    const map = page.getByTestId("rescue-journey-map");
    const dialog = map.getByTestId("expanded-map");
    const handle = dialog.getByTestId("mission-sheet-handle");
    const options = page.getByTestId("pickup-options");
    const close = async () => {
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
    };
    await page.goto("/ngo/claims/" + trip.claim.id);
    await map.getByTestId("location-map").waitFor();
    for (const [width, height] of [
      [390, 844],
      [1440, 960],
      [320, 700],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      const summary = map.locator("summary").first();
      await summary.click();
      await map.getByTestId("location-map").waitFor({ state: "detached" });
      await page
        .getByRole("button", { name: "View map · Delivery destination" })
        .click();
      await dialog.getByTestId("location-map").waitFor();
      await dialog.locator(".leaflet-marker-icon").nth(1).waitFor();
      await page.waitForFunction(() => {
        const surface = document.querySelector("dialog[open] .leaflet-container");
        if (!surface) return false;
        const frame = surface.getBoundingClientRect();
        const pins = [...surface.querySelectorAll(".leaflet-marker-icon")];
        const dest = pins.find(pin => pin.title === "Delivery")?.getBoundingClientRect();
        return dest && Math.abs(dest.x + dest.width / 2 - (frame.x + frame.width / 2)) < 5 &&
          pins.length === 2 && pins.every(pin => {
            const box = pin.getBoundingClientRect();
            return box.left >= frame.left && box.top >= frame.top &&
              box.right <= frame.right && box.bottom <= frame.bottom;
          });
      });
      assert.equal(await handle.getAttribute("aria-expanded"), "false");
      await handle.click();
      await dialog.getByTestId("rescue-next-action").waitFor();
      assert.equal(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        true,
      );
      await close();
      await map.getByTestId("expand-map").click();
      await dialog.waitFor();
      await close();
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/ngo/claims/" + claim.id);
    await options.waitFor();
    assert.equal(await map.getByTestId("location-map").count(), 0);
    await options.locator("summary").click();
    await options
      .getByRole("button", { name: "I will collect this food" })
      .click();
    const input = options.locator("input");
    await input.fill("213");
    await map.getByTestId("location-map").waitFor();
    await map.getByTestId("expand-map").click();
    await handle.click();
    assert.equal(await dialog.locator("input").inputValue(), "213");
    await dialog.locator("input").fill("2134");
    await close();
    assert.equal(await input.inputValue(), "2134");
    await page
      .getByRole("button", { name: "View map · Pickup from donor" })
      .click();
    await handle.click();
    const code = await issue({ donor, ngo, donation, claim }, "PICKUP");
    await dialog.locator("input").fill(code);
    await dialog.getByRole("button", { name: "Verify pickup" }).click();
    await dialog
      .getByRole("button", { name: "Food arrived at our NGO" })
      .click();
    await dialog
      .getByRole("link", { name: "Record delivery receipt" })
      .waitFor();
    await close();
    assert.equal(
      (await jsonResult("/api/claims?id=" + claim.id, { cookie: ngo })).claim
        .status,
      "DELIVERED",
    );
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
