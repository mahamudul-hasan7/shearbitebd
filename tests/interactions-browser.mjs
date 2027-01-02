import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

export async function checkInteractions({
  base,
  login,
  newDonation,
  assignedRescue,
  prisma,
}) {
  const out = ".local-postgres/interactions";
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  });
  const errors = [];
  let page;
  async function open(cookie, width, path) {
    const ctx = await browser.newContext({
      baseURL: base,
      viewport: { width, height: 844 },
      hasTouch: width < 768,
      isMobile: width < 768,
    });
    const [name, value] = cookie.split("=");
    await ctx.addCookies([
      { name, value, url: base, httpOnly: true, sameSite: "Lax" },
    ]);
    await ctx.addInitScript(() =>
      localStorage.setItem("sharebite_preferred_lang", "en"),
    );
    page = await ctx.newPage();
    page.setDefaultTimeout(7500);
    page.on("pageerror", (e) => errors.push(e.message));
    await visit(path);
  }
  async function visit(path) {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await page.locator("main h1").first().waitFor();
    await page.locator('html[lang="en"]').waitFor();
    await page.evaluate(() => document.fonts.ready);
  }
  async function glide(tone, width, tag = "") {
    const group = page.locator(tag + '[data-glide="' + tone + '"]:visible').first();
    const button = group.locator("button:visible").nth(1);
    await button.click();
    await group.locator(":scope > i").evaluate(async (el) => {
      await new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(r)),
      );
      await Promise.allSettled(el.getAnimations().map((a) => a.finished));
    });
    const metrics = await group.evaluate((el) => {
      const pill = el.querySelector("i").getBoundingClientRect();
      const active = el
        .querySelector("button:is([aria-selected=true],[aria-pressed=true])")
        .getBoundingClientRect();
      return {
        delta: Math.max(
          ...["left", "top", "width", "height"].map((k) =>
            Math.abs(pill[k] - active[k]),
          ),
        ),
        width: pill.width,
        zoom: Number(getComputedStyle(document.documentElement).zoom),
      };
    });
    assert.ok(metrics.delta < 2 && metrics.width > 10, JSON.stringify(metrics));
    assert.equal(metrics.zoom, width < 768 ? 0.8 : 1);
    await group.screenshot({ path: out + "/" + tone + width + ".png" });
  }
  try {
    const { cookie: donor } = await login();
    const { cookie: ngo } = await login("NGO");
    const { cookie: admin } = await login("ADMIN");
    for (const width of [390, 1280]) {
      await newDonation(donor);
      await open(donor, width, "/donor/dashboard");
      await glide("soft", width);
      const profile = page.getByRole("button", {
        name: "Open account menu",
        exact: true,
      });
      await profile.click();
      const menu = page.getByRole("dialog").first();
      await menu.waitFor();
      const origin = await menu.evaluate((el) => el.style.transformOrigin);
      assert.ok(
        origin.includes("%") &&
          (origin.includes("top") || origin.includes("0%")),
        origin,
      );
      await page.keyboard.press("Escape");
      await menu.waitFor({ state: "hidden" });
      await visit("/donor/notifications");
      await glide("paper", width);
      await visit("/donor/settings");
      const toggle = page.locator("main [role=switch]").first();
      await toggle.waitFor();
      const was = await toggle.getAttribute("aria-checked");
      await toggle.click();
      assert.notEqual(await toggle.getAttribute("aria-checked"), was);
      await toggle.click();
      await visit("/donor/dashboard");
      const active = page
        .getByTestId("donor-active-donation")
        .filter({
          has: page.getByTestId("donor-active-cancel"),
        })
        .first();
      const targetId = await active.getAttribute("data-donation-id");
      assert.ok(targetId);
      await active.getByTestId("donor-active-cancel").click();
      const cancel = page.locator("button[data-hold]").first();
      await cancel.waitFor();
      await page
        .locator("dialog select, [role=dialog] select")
        .first()
        .selectOption({ index: 1 });
      await cancel.click({ delay: 420 });
      assert.equal(await cancel.getAttribute("data-hold"), "idle");
      const box = await cancel.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x - 16, box.y - 16);
      await page.mouse.up();
      assert.equal(await cancel.getAttribute("data-hold"), "idle");
      await cancel.screenshot({ path: out + "/cancel" + width + ".png" });
      if (width === 390) {
        await cancel.tap();
        assert.equal(await cancel.getAttribute("data-hold"), "again");
        await cancel.tap();
      } else await cancel.click({ delay: 960 });
      await cancel.waitFor({ state: "hidden" });
      assert.equal(
        (await prisma.donation.findUnique({ where: { id: targetId } })).status,
        "CANCELLED",
      );
      await page.context().close();
      const next = (await newDonation(donor)).body.donation;
      await open(ngo, width, "/ngo/donations/" + next.id);
      const heart = page.locator("button:has(svg[data-saved])").first();
      await heart.waitFor();
      await heart.click();
      await heart.locator('svg[data-saved="true"]').waitFor();
      await heart.screenshot({ path: out + "/heart" + width + ".png" });
      await heart.click();
      await heart.locator('svg[data-saved="false"]').waitFor();
      await visit("/ngo/discover");
      await glide("filter", width);
      await visit("/ngo/requests/new");
      const save = page.getByRole("button", { name: "Save draft", exact: true });
      await save.click();
      await save.locator('svg[data-saved="true"]').waitFor();
      await save.locator('svg[data-saved="false"]').waitFor();
      await page.getByRole("button", { name: "Clear saved draft", exact: true }).click();
      const clear = page.locator("dialog[open] button[data-hold]");
      await clear.click();
      assert.equal(await clear.getAttribute("data-hold"), "again");
      await page.keyboard.press("Escape");
      await clear.waitFor({ state: "hidden" });
      await visit("/ngo/impact");
      await glide("brand", width);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.locator('[data-glide="brand"] button').first().click();
      const animations = await page
        .locator('[data-glide="brand"] i')
        .evaluate((el) =>
          el
            .getAnimations()
            .map((animation) => Number(animation.effect.getTiming().duration)),
        );
      assert.ok(
        animations.every((duration) => duration < 1),
        JSON.stringify(animations),
      );
      await page.context().close();
      await open(admin, width, "/admin/dashboard");
      const sw = page.getByTestId("demo-role-toggle");
      if (await sw.isVisible()) {
        await sw.click();
        const menu = page.getByRole("group", {
          name: "Quick Switch",
          exact: true,
        });
        await menu.waitFor();
        assert.match(
          await menu.evaluate((el) => el.style.transformOrigin),
          /top$/,
        );
        await page.keyboard.press("Escape");
      }
      await visit("/admin/reports?tab=support");
      await glide("admin", width, "div");
      await page.context().close();
      const rescue = await assignedRescue();
      // Check the dashboard while assigned, before release creates a fresh job offer.
      await open(rescue.volunteer, width, "/volunteer/dashboard");
      await glide("filter", width);
      await page.context().close();
      await open(
        rescue.volunteer,
        width,
        "/volunteer/missions/mission-" + rescue.claim.id,
      );
      await page
        .getByRole("button", { name: "Release mission", exact: true })
        .click();
      const release = page.getByRole("button", {
        name: "Confirm release",
        exact: true,
      });
      await release.waitFor();
      if (width === 390) await release.click({ delay: 960 });
      else await release.press("Enter");
      await page.waitForURL("**/volunteer/dispatches**");
      assert.equal(
        (
          await prisma.claim.findUniqueOrThrow({
            where: { id: rescue.claim.id },
          })
        ).volunteerProfileId,
        null,
      );
      await page.context().close();
      console.log("All four roles passed", width);
    }
    assert.deepEqual(errors, []);
  } catch (e) {
    if (page && !page.isClosed()) {
      console.log("Interaction failed at", page.url());
      await page.screenshot({ path: out + "/failure.png" });
    }
    throw e;
  } finally {
    await browser.close();
  }
}
