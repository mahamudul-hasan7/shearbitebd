import assert from "node:assert/strict";
import { chromium } from "playwright";
import { userControlsFixture } from "./admin-users.integration.mjs";

export async function runAccountControls(helpers) {
  const f = userControlsFixture(helpers);
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH });
  const errors = [];
  try {
    for (const [role, route] of [
      ["DONOR", "/donor/settings"], ["NGO", "/ngo/settings"], ["VOLUNTEER", "/volunteer/id-card"],
    ]) {
      for (const [width, lang] of [[360, "bn"], [1440, "en"]]) {
        const user = await f.target(role);
        const cookie = await f.signIn(user);
        const [name, value] = cookie.split("=");
        const context = await browser.newContext({ baseURL: f.base, viewport: { width, height: 800 } });
        await context.addCookies([{ name, value, url: f.base, httpOnly: true }]);
        const page = await context.newPage();
        page.on("pageerror", (err) => errors.push(err.message));
        page.setDefaultTimeout(20000);
        await page.addInitScript((locale) => localStorage.setItem("sharebite_preferred_lang", locale), lang);
        if (role === "VOLUNTEER") {
          // Earlier scenarios can leave a live offer above the controls.
          await page.addLocatorHandler(page.getByTestId("rider-incoming-offer"), async () => {
            await page.keyboard.press("Escape");
          });
        }
        await page.goto(route);
        const controls = page.locator("#account-controls");
        await controls.waitFor();
        assert.match(await controls.innerText(), lang === "bn" ? /সাময়িক/ : /Deactivate account/);
        await page.getByTestId("account-delete").click();
        const dialog = page.getByTestId("account-review");
        await dialog.locator("input[name=confirmation]").waitFor();
        const submit = dialog.locator('button[type="submit"]');
        assert.equal(await submit.isDisabled(), true);
        assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        if (process.env.ACCOUNT_SCREENSHOTS) {
          await page.screenshot({ path: `.local-postgres/account-${role}-${width}.png`, animations: "disabled" });
        }
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
        const deleting = lang === "en";
        await page.getByTestId(deleting ? "account-delete" : "account-deactivate").click();
        if (deleting) await dialog.locator("input[name=confirmation]").fill("DELETE");
        await dialog.locator("input[name=verifyPassword]").fill(f.fixturePassword);
        await submit.click();
        assert.equal(await submit.getAttribute("data-hold"), "again");
        assert.equal(await dialog.isVisible(), true);
        await submit.click();
        await page.waitForURL(deleting ? "**/login?account=deleted" : "**/login?account=deactivated");
        assert.equal((await f.request("/api/profile", { cookie })).status, 401);
        const stored = await f.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
        assert.ok(deleting ? stored.deletedAt : stored.deactivatedAt);
        console.log(role, width, lang, "confirmed");
        await context.close();
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
