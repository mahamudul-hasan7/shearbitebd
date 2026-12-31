import assert from "node:assert/strict";
import { mkdir, readFile, stat } from "node:fs/promises";
import { chromium } from "playwright";
import { uiLabel } from "../tests/ui-labels.mjs";

const baseURL = process.env.BASE_URL || "http://127.0.0.1:3000";
const walkthrough = "https://www.youtube-nocookie.com/embed/ZFzDSvDN3pY";
const photos = JSON.parse(await readFile(new URL("../src/components/home/hero-photos.json", import.meta.url), "utf8"));
const [leadPhoto, ...galleryPhotos] = photos;
assert.equal(photos.length, 5);
await mkdir(".local-postgres/hero-story", { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
  channel: process.env.PLAYWRIGHT_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
});

try {
  const layouts = [[320, 568, "bn"], [320, 568, "en"], [390, 844, "en"], [768, 1024, "bn"], [1440, 900, "bn"], [1920, 1080, "en"], [3840, 2160, "bn"]];
  for (const [width, height, language] of layouts) {
    const testRotation = (width === 320 && language === "bn") || width === 1440;
    const reducedMotion = width === 1920;
    const context = await browser.newContext({ baseURL, viewport: { width, height }, reducedMotion: reducedMotion ? "reduce" : "no-preference" });
    await context.addInitScript(lang => {
      if (window === window.top) localStorage.setItem("sharebite_preferred_lang", lang);
    }, language);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    if (testRotation || reducedMotion) await page.clock.install();
    await page.goto("/", { waitUntil: "networkidle" });
    await page.waitForFunction(lang => document.documentElement.lang === lang, language);

    const hero = page.locator(width < 1024 ? "#mobile-home" : "#hero");
    const media = hero.getByTestId("hero-story-media");
    const image = media.locator("img[data-active]");
    assert.equal(await hero.locator('button[aria-pressed]').count(), 0);
    assert.equal(await hero.getByRole("button", {name: /Next photo|Previous photo|Pause photos|পরের ছবি|আগের ছবি|ছবি থামান/i}).count(), 0);
    assert.equal(await hero.getByRole("link", { name: uiLabel("AI image credits", language), exact: true }).count(), 0);
    assert.equal(await image.getAttribute("alt"), uiLabel(leadPhoto.alt, language));
    await image.evaluate(img => img.decode());
    assert.equal(await image.getAttribute("loading"), null, "Lead image is not lazy loaded");
    assert.equal(await page.locator("video").count(), 0);

    const heroBounds = await hero.boundingBox();
    const imageBounds = await image.boundingBox();
    assert.ok(Math.abs(heroBounds.y - imageBounds.y) < 2, "The background begins at the top of the hero");
    if (width < 640) {
      assert.ok(imageBounds.height >= 230 && imageBounds.height < heroBounds.height, "Phone framing keeps the handover visible above the copy");
    } else {
      assert.ok(Math.abs(heroBounds.height - imageBounds.height) < 2, "Keep the photo as the hero background");
    }
    if (width >= 1024) {
      assert.ok(imageBounds.width <= 1601);
      assert.ok(Math.abs(imageBounds.x - heroBounds.x - (heroBounds.width - imageBounds.width) / 2) < 2, "Keep the desktop photo centred");
    }
    const processHref = width < 1024 ? "#mobile-process" : "#how-it-works";
    const videoButton = hero.getByRole("button", { name: uiLabel("Watch demo video", language), exact: true });
    assert.equal(await page.locator("iframe").count(), 0, "The player loads only when requested");
    assert.equal(await page.locator(processHref).count(), 1);
    const menu = page.locator("footer:visible details").first();
    if (width < 1024) await menu.evaluate(el => el.open = true);
    const steps = page.getByRole("link", { name: uiLabel("Rescue steps", language), exact: true }).first();
    assert.equal(await steps.getAttribute("href"), processHref);
    if (width < 1024) await menu.evaluate(el => el.open = false);
    if (width === 320) {
      const actions = [
        hero.getByRole("link", { name: uiLabel("Join ShareBite", language), exact: true }),
        videoButton,
      ];
      for (const action of actions) {
        const bounds = await action.boundingBox();
        assert.ok(bounds && bounds.height >= 44 && bounds.y >= 0 && bounds.y + bounds.height <= height,
          `Both hero actions fit on the first screen at ${width} × ${height} (${language})`);
      }
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `.local-postgres/hero-story/hero-${width}-${language}.png` });
    await context.route(walkthrough + "**", route => route.fulfill({ contentType: "text/html", body: "<title>Demo player</title>" }));
    const dialog = page.getByRole("dialog", { name: uiLabel("How ShareBite BD works", language) });
    await videoButton.click();
    await dialog.waitFor();
    const player = dialog.locator("iframe");
    const playerUrl = new URL(await player.getAttribute("src"));
    assert.equal(playerUrl.origin + playerUrl.pathname, walkthrough);
    assert.equal(playerUrl.searchParams.get("autoplay"), "1");
    assert.equal(playerUrl.searchParams.get("playsinline"), "1");
    const bounds = await player.boundingBox();
    assert.ok(bounds && bounds.width > 0 && bounds.height > 0 && bounds.x >= 0 && bounds.x + bounds.width <= width && bounds.y + bounds.height <= height);
    assert.equal(page.url(), new URL("/", baseURL).href);
    assert.equal(context.pages().length, 1);
    if (width === 1440) await page.keyboard.press("Escape");
    else await dialog.getByRole("button", { name: uiLabel("Close video", language) }).click();
    await dialog.waitFor({ state: "detached" });
    assert.equal(await page.locator("iframe").count(), 0, "Closing the video unloads the player");
    assert.equal(await videoButton.evaluate(button => document.activeElement === button), true);

    // Closing the video restores focus to its trigger. On short phones this can
    // scroll the photo out of view, where the carousel intentionally pauses.
    await page.evaluate(() => window.scrollTo({top: 0, behavior: "instant"}));
    await media.scrollIntoViewIfNeeded();
    if (testRotation || reducedMotion) await page.clock.runFor(150);
    if (testRotation) {
      const nextPhotos = width === 1440 ? [...galleryPhotos, leadPhoto] : galleryPhotos.slice(0, 1);
      for (const photo of nextPhotos) {
        await page.clock.fastForward(7000);
        await media.getByRole("img", { name: uiLabel(photo.alt, language), exact: true }).waitFor();
        await image.evaluate(img => img.decode());
        assert.ok(await media.locator("img").count() <= 2, "Only the current and transition images are mounted");
      }
    }
    if (reducedMotion) {
      await page.clock.fastForward(8000);
      assert.equal(await image.getAttribute("alt"), uiLabel(leadPhoto.alt, language), "Reduced motion stops autoplay");
    }

    const gallery = page.locator(processHref);
    await gallery.getByRole("heading").first().waitFor();
    assert.equal(await gallery.locator("button.step").count(), galleryPhotos.length);
    for (const [i, photo] of galleryPhotos.entries()) {
      const step = gallery.locator("button.step").nth(i);
      await step.click();
      assert.equal(await step.getAttribute("aria-pressed"), "true");
      const photograph = gallery.getByRole("img", { name: uiLabel(photo.alt, language), exact: true });
      await photograph.scrollIntoViewIfNeeded();
      await photograph.evaluate(img => img.decode());
      assert.equal(await photograph.getAttribute("loading"), "lazy");
      assert.ok(await gallery.locator(".caption b").innerText());
    }
    const tools = page.locator(".show:visible .tools button");
    assert.equal(await tools.count(), 5);
    for (const tool of await tools.all()) {
      await tool.click();
      assert.equal(await tool.getAttribute("aria-pressed"), "true");
    }
    if (width === 390 || width === 1440) {
      await gallery.screenshot({ path: `.local-postgres/hero-story/gallery-${width}.png` });
    }

    assert.equal(await page.locator("footer").getByRole("link", { name: uiLabel("AI image credits", language), exact: true }).count(), 0);
    const creditsResponse = await page.request.get("/images/hero/CREDITS.md");
    assert.equal(creditsResponse.status(), 200);
    const credits = await creditsResponse.text();
    assert.match(credits, /AI-generated illustrations/);
    for (const photo of photos) assert.ok(credits.includes(photo.src.split("/").at(-1)));
    assert.deepEqual(errors, []);
    console.log(`Landing checks passed at ${width} × ${height} (${language}).`);
    await context.close();
  }
  const sizes = await Promise.all(photos.map(async photo => (await stat(`public${photo.src}`)).size));
  assert.ok(sizes.reduce((total, size) => total + size, 0) < 1_500_000, "Five local photographs stay below 1.5 MB combined");
} finally {
  await browser.close();
}
