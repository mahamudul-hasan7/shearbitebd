import assert from "node:assert/strict";
import QRCode from "qrcode";
import { chromium } from "playwright";

export async function checkMissionMapSheet({ base, prisma, assignedRescue, issue, handover }) {
  await prisma.address.updateMany({
    where: { ownerId: "test-DONOR" },
    data: { latitude: 23.781427, longitude: 90.421236 },
  });
  await prisma.address.updateMany({
    where: { ownerId: "test-NGO" },
    data: { latitude: 23.796178, longitude: 90.434659 },
  });
  const mission = await assignedRescue();
  const browser = await chromium.launch({
    headless: true,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
  });
  try {
    const context = await browser.newContext({
      baseURL: base,
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      permissions: ["geolocation"],
      geolocation: { latitude: 23.782, longitude: 90.42 },
    });
    const [name, value] = mission.volunteer.split("=");
    await context.addCookies([{ name, value, url: base, httpOnly: true, sameSite: "Lax" }]);
    await context.addInitScript(() => localStorage.setItem("sharebite_preferred_lang", "en"));
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.setDefaultTimeout(10000);
    const touch = await context.newCDPSession(page);
    const dialog = page.getByTestId("expanded-map");
    const sheet = dialog.getByTestId("mission-map-sheet");
    const handle = sheet.getByTestId("mission-sheet-handle");
    const button = (name) => sheet.getByRole("button", { name, exact: true });
    const snapshot = (label) =>
      page.screenshot({ path: ".local-postgres/sheet-" + label + ".png", animations: "disabled" });
    async function swipe(dy) {
      const box = await handle.boundingBox();
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      for (let i = 1; i <= 5; i++) {
        await page.waitForTimeout(40);
        await touch.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x, y: y + (i * dy) / 5 }],
        });
      }
      await page.waitForTimeout(80);
      await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      // Let the touch fling and snap animation settle before the next independent tap.
      await page.waitForTimeout(500);
      assert.equal(await handle.getAttribute("aria-expanded"), String(dy < 0));
    }
    try {
      await page.goto("/volunteer/missions/mission-" + mission.claim.id, { waitUntil: "networkidle" });
      await page.getByTestId("expand-map").tap();
      await handle.waitFor();
      await dialog.locator(".leaflet-container").waitFor();
      assert.equal(await handle.getAttribute("aria-expanded"), "false");
      await snapshot("closed");
      await swipe(-155);
      await snapshot("open");
      await button("Release mission").tap();
      await page.getByRole("button", { name: "Keep mission", exact: true }).tap();
      await button("Mission chat").tap();
      await page.getByRole("button", { name: "Close chat", exact: true }).tap();
      await sheet.getByText("Issues & rescue history", { exact: true }).tap();
      await sheet.locator("summary").filter({ hasText: /^Location sharing$/ }).tap();
      await sheet.getByTestId("toggle-live-gps").tap();
      const live = sheet.locator('[data-testid="live-rider-gps-banner"][data-live="true"]');
      await live.waitFor();
      await swipe(150);
      await handle.tap();
      await live.waitFor();
      const stop = sheet.getByTestId("sheet-toggle-live-gps");
      assert.equal((await stop.innerText()).trim(), "Stop live GPS");
      await stop.tap();
      await live.waitFor({ state: "hidden" });
      await button("Start pickup trip").tap();
      await button("I have arrived at pickup").tap();
      const code = sheet.getByLabel("Six-digit handover code", { exact: true });
      await code.waitFor();
      await snapshot("pickup");
      const pickup = await issue(mission, "PICKUP");
      await code.fill(pickup);
      await swipe(130);
      await swipe(-130);
      assert.equal(await code.inputValue(), pickup);
      await button("Confirm pickup").tap();
      await button("Start delivery trip").tap();
      await button("I have arrived at the NGO").tap();
      const issued = await handover(mission, mission.ngo, "issue", "DELIVERY");
      assert.equal(issued.status, 200);
      const { qrPayload } = await issued.json();
      await sheet.getByTestId("mission-qr-image").setInputFiles({
        name: "delivery.png",
        mimeType: "image/png",
        buffer: await QRCode.toBuffer(qrPayload),
      });
      await sheet.getByTestId("scanned-handover-qr").waitFor();
      await button("Confirm delivery").tap();
      await page.getByRole("link", { name: "View mission history", exact: true }).waitFor();
      assert.equal(
        (await prisma.claim.findUniqueOrThrow({ where: { id: mission.claim.id } })).status,
        "DELIVERED",
      );
      assert.deepEqual(errors, []);
    } catch (error) {
      await snapshot("failure");
      throw error;
    }
  } finally {
    await browser.close();
  }
}
