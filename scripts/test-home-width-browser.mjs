import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { uiLabel } from "../tests/ui-labels.mjs";
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
const artifacts = ".local-postgres/home-width";
await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH, channel: process.env.PLAYWRIGHT_CHANNEL });
const results = [];
async function inspect(page, width, language) {
  await page.evaluate(() => document.fonts.ready);
  const geometry = await page.evaluate(() => {
    const box = element => {
      const rect = element.getBoundingClientRect(), style = getComputedStyle(element);
      return { name: element.dataset.homeContainer, x: rect.x, width: rect.width, left: rect.x + parseFloat(style.paddingLeft), right: rect.right - parseFloat(style.paddingRight) };
    };
    const containers = [...document.querySelectorAll("[data-home-container]")].filter(element => element.getBoundingClientRect().width > 0).map(box);
    const workflow = document.querySelector('[data-testid="hero-workflow"]')?.getBoundingClientRect();
    const backdrop = document.querySelector('[data-testid="hero-backdrop"]')?.getBoundingClientRect();
    const header = document.querySelector('[data-home-container="header"]');
    const headerItems = header ? [...header.children].filter(element => element.getBoundingClientRect().width > 0).map(element => { const rect = element.getBoundingClientRect(); return { left: rect.left, right: rect.right }; }) : [];
    const mobileHeader = document.querySelector('[data-testid="mobile-landing"] header');
    const mobileHeaderItems = mobileHeader ? [...mobileHeader.children].filter(element => element.getBoundingClientRect().width > 0).map(element => { const rect = element.getBoundingClientRect(); return { left: rect.left, right: rect.right }; }) : [];
    const mobileHeroItems = [...document.querySelectorAll('#mobile-home h1, #mobile-home a, #mobile-home button')].filter(element => element.checkVisibility()).map(element => element.getBoundingClientRect().toJSON());
    // The stable scrollbar gutter is outside the page content box on Windows.
    return { viewport: document.body.getBoundingClientRect().width, overflow: document.documentElement.scrollWidth > innerWidth, containers, workflow: workflow?.toJSON(), backdrop: backdrop?.toJSON(), headerItems, mobileHeaderItems, mobileHeroItems };
  });
  const primary = page.getByRole("link", { name: uiLabel("Join ShareBite", language), exact: true }).filter({visible:true}).first();
  assert.equal(await primary.getAttribute("href"), "/role-selection");
  assert.ok(await page.locator('a[href="/login"]:visible').count(), "Sign in remains available");
  assert.ok(await page.locator('a[href="/register?role=volunteer"]:visible').count(), "Rider registration is discoverable");
  assert.equal(geometry.overflow, false, `${width}/${language}: horizontal overflow`);
  if (width >= 1024) {
    assert.equal(geometry.containers.length, 11, "Header, hero, six content sections, FAQ, CTA and footer share the page grid");
    const header = geometry.containers.find(item => item.name === "header");
    for (const item of geometry.containers) {
      for (const key of ["x", "width", "left", "right"]) assert.ok(Math.abs(item[key] - header[key]) < 1, `${width}/${language}: ${item.name} does not align with header ${key}`);
      assert.ok(item.x >= 0 && item.x + item.width <= geometry.viewport + 1);
    }
    assert.ok(Math.abs(header.width - Math.min(geometry.viewport, 1600)) < 1);
    assert.ok(Math.abs(header.x - (geometry.viewport - header.width) / 2) < 1);
    if (width >= 1920) assert.ok(header.right - header.left >= 1500, "Large displays should use the wider shared content grid");
    assert.ok(Math.abs(geometry.workflow.x - header.left) < 1, "Workflow left edge aligns with the logo/content edge");
    assert.ok(Math.abs(geometry.workflow.right - header.right) < 1, "Workflow right edge aligns with the header/content edge");
    assert.ok(Math.abs(geometry.backdrop.x - header.x) < 1 && Math.abs(geometry.backdrop.width - header.width) < 1, "Hero background and page container use the same maximum width");
    assert.ok(geometry.headerItems.every(item => item.left >= header.left - 1 && item.right <= header.right + 1), "All navigation groups remain inside the shared content edges");
    for (let i = 1; i < geometry.headerItems.length; i++) assert.ok(geometry.headerItems[i - 1].right <= geometry.headerItems[i].left + 1, "Navigation groups must not overlap");
    for (const selector of [".faq:visible .split > div", ".call:visible p"]) {
      const reading = await page.locator(selector).first().boundingBox();
      assert.ok(reading.width <= 833, "Centred text blocks retain a readable line length");
    }
  } else {
    assert.equal(geometry.containers.length, 0, "Keep the existing separate mobile layout");
    await page.locator("#mobile-home").waitFor();
    assert.ok(geometry.mobileHeaderItems.every(item => item.left >= 0 && item.right <= geometry.viewport + 1), `${width}/${language}: mobile header stays inside the screen`);
    for (let i = 1; i < geometry.mobileHeaderItems.length; i++) assert.ok(geometry.mobileHeaderItems[i - 1].right <= geometry.mobileHeaderItems[i].left + 1, "Mobile brand and controls must not overlap");
    assert.ok(geometry.mobileHeroItems.every(item => item.x >= 0 && item.right <= geometry.viewport + 1), `${width}/${language}: hero heading and actions stay inside the screen`);
  }
  return geometry;
}
try {
  const widths = [280, 320, 360, 390, 430, 639, 640, 767, 768, 820, 1023, 1024, 1100, 1280, 1366, 1440, 1536, 1600, 1920, 2560, 3440, 3840];
  for (const width of widths) {
    for (const language of ["bn", "en"]) {
      const height = width >= 1920 ? 1080 : width === 320 ? 568 : width === 1024 ? 600 : 900;
      const context = await browser.newContext({ baseURL: base, viewport: { width, height }, reducedMotion: "reduce" });
      await context.addInitScript(language => localStorage.setItem("sharebite_preferred_lang", language), language);
      const page = await context.newPage(), errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto("/", { waitUntil: "networkidle" });
      const geometry = await inspect(page, width, language);
      if (width >= 1024) {
        assert.equal(await page.locator('[data-home-container="header"] > nav').evaluate(nav => {
          const bounds = nav.getBoundingClientRect();
          return [...nav.querySelectorAll(":scope > a")].every(link => { const box = link.getBoundingClientRect(); return box.left >= bounds.left - 1 && box.right <= bounds.right + 1; });
        }), true, "Every desktop navigation label must fit without being clipped");
        const faq = page.locator("#faq .question button").first();
        const wasOpen = await faq.getAttribute("aria-expanded");
        await faq.click(); assert.notEqual(await faq.getAttribute("aria-expanded"), wasOpen);
        await inspect(page, width, language);
        await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      }
      if (language === "bn" && [280, 320, 820, 1024, 1440, 1920, 3840].includes(width)) await page.screenshot({ path: `${artifacts}/after-${width}.png`, fullPage: width === 1920 });
      assert.deepEqual(errors, []);
      results.push({ width, language, container: geometry.containers.find(item => item.name === "header"), passed: true });
      await context.close(); console.log(`Passed landing alignment: ${width}px ${language}`);
    }
  }
  // A single open page must keep its alignment as a window is enlarged and shrunk.
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await page.addInitScript(() => localStorage.setItem("sharebite_preferred_lang", "en"));
  await page.goto(base, { waitUntil: "networkidle" });
  for (const width of [1920, 3840, 1024, 1440, 1023, 820, 390, 280, 844, 1024, 1440]) {
    await page.setViewportSize({ width, height: width === 844 ? 390 : 900 });
    await inspect(page, width, "en");
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const menu = page.getByRole("button", { name: uiLabel("Toggle Navigation Menu", "en"), exact: true });
  await menu.click();
  const dialog = page.locator("#mobile-home-menu");
  await dialog.waitFor({ state: "visible" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await dialog.waitFor({ state: "detached" });
  assert.notEqual(await page.evaluate(() => document.body.style.overflow), "hidden", "Desktop resize releases the mobile menu scroll lock");
  await inspect(page, 1440, "en");
  await page.setViewportSize({ width: 844, height: 390 });
  await menu.click();
  await dialog.waitFor({ state: "visible" });
  const panel = await dialog.locator(":scope > div").boundingBox();
  assert.ok(panel.y >= 0 && panel.y + panel.height <= 390, "Landscape menu fits the available height");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  await page.goto(base + "/login", { waitUntil: "networkidle" });
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).minWidth), "320px", "The narrow landing-page exception must not change other pages");
  await page.close();
  await writeFile(`${artifacts}/alignment-checks.json`, JSON.stringify(results, null, 2));
  console.log(`${results.length} landing viewport/language cases, live resizing, menu rotation and other-page isolation passed.`);
} finally { await browser.close(); }
