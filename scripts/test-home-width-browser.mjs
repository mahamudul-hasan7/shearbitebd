import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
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
    return { viewport: document.documentElement.clientWidth, overflow: document.documentElement.scrollWidth > innerWidth, containers, workflow: workflow?.toJSON(), backdrop: backdrop?.toJSON(), headerItems };
  });
  assert.equal(geometry.overflow, false, `${width}/${language}: horizontal overflow`);
  if (width >= 1024) {
    assert.equal(geometry.containers.length, 9, "Header, hero, four content sections, FAQ, CTA and footer share the page grid");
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
    for (const name of ["faq", "cta"]) {
      const reading = await page.locator(`[data-home-container="${name}"] > div`).first().boundingBox();
      assert.ok(reading.width <= 833, "Centred text blocks retain a readable line length");
    }
  } else {
    assert.equal(geometry.containers.length, 0, "Keep the existing separate mobile layout");
    await page.locator("#mobile-home").waitFor();
  }
  return geometry;
}
try {
  const widths = [320, 390, 768, 1024, 1280, 1366, 1440, 1536, 1600, 1920, 2560, 3440, 3840];
  for (const width of widths) {
    for (const language of width < 1024 ? ["bn"] : ["bn", "en"]) {
      const context = await browser.newContext({ baseURL: base, viewport: { width, height: width >= 1920 ? 1080 : 900 }, reducedMotion: "reduce" });
      await context.addInitScript(language => localStorage.setItem("sharebite_preferred_lang", language), language);
      const page = await context.newPage(), errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto("/", { waitUntil: "networkidle" });
      const geometry = await inspect(page, width, language);
      if (width >= 1024) {
        const faq = page.locator("#faq button").first();
        const wasOpen = await faq.getAttribute("aria-expanded");
        await faq.click(); assert.notEqual(await faq.getAttribute("aria-expanded"), wasOpen);
        await inspect(page, width, language);
        await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      }
      if (language === "bn" && [320, 1440, 1920, 3840].includes(width)) await page.screenshot({ path: `${artifacts}/after-${width}.png`, fullPage: width === 1920 });
      assert.deepEqual(errors, []);
      results.push({ width, language, container: geometry.containers.find(item => item.name === "header"), passed: true });
      await context.close(); console.log(`Passed landing alignment: ${width}px ${language}`);
    }
  }
  // A single open page must keep its alignment as a window is enlarged and shrunk.
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await page.addInitScript(() => localStorage.setItem("sharebite_preferred_lang", "en"));
  await page.goto(base, { waitUntil: "networkidle" });
  for (const width of [1920, 3840, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await inspect(page, width, "en");
  }
  await page.close();
  await writeFile(`${artifacts}/alignment-checks.json`, JSON.stringify(results, null, 2));
  console.log(`${results.length} landing viewport/language cases plus live resizing passed.`);
} finally { await browser.close(); }
