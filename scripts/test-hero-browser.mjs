import assert from "node:assert/strict";
import { mkdir, readFile, stat } from "node:fs/promises";
import { chromium } from "playwright";
import { uiLabel } from "../tests/ui-labels.mjs";

const baseURL = process.env.BASE_URL || "http://127.0.0.1:3000";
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
    const context = await browser.newContext({ baseURL, viewport: { width, height } });
    await context.addInitScript(lang => localStorage.setItem("sharebite_preferred_lang", lang), language);
    const page = await context.newPage();
    const errors = [];
    const videoRequests = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => {
      if (new URL(request.url()).pathname.endsWith("/sharebite-walkthrough.mp4")) videoRequests.push(request.url());
    });
    await page.goto("/", { waitUntil: "networkidle" });
    await page.waitForFunction(lang => document.documentElement.lang === lang, language);

    const hero = page.locator(width < 1024 ? "#mobile-home" : "#hero");
    const image = hero.getByTestId("hero-story-media").getByRole("img");
    assert.equal(await hero.getByTestId("hero-story-controls").count(), 0);
    assert.equal(await hero.getByRole("link", { name: uiLabel("AI image credits", language), exact: true }).count(), 0);
    assert.equal(await image.getAttribute("alt"), uiLabel(leadPhoto.alt, language));
    await image.evaluate(img => img.decode());
    assert.equal(await image.getAttribute("loading"), null, "Lead image is not lazy loaded");
    assert.equal(videoRequests.length, 0, "Only download the walkthrough after opening the player");
    if (width === 320 || width === 1920) {
      const opener = width >= 1024
        ? hero.getByTestId("open-hero-video")
        : hero.getByRole("button", { name: uiLabel("Watch demo", language), exact: true });
      const dialog = page.getByTestId("hero-video-modal");
      const video = dialog.getByTestId("rescue-walkthrough-video");
      await opener.click();
      await dialog.waitFor({ state: "visible" });
      await page.waitForFunction(() => {
        const player = document.querySelector("[data-testid=rescue-walkthrough-video]");
        return player?.readyState >= 2 && player.currentTime > 0;
      });
      const playback = await video.evaluate(player => ({
        duration: player.duration,
        source: player.currentSrc,
        captions: Array.from(player.querySelectorAll("track"), track => [track.srclang, track.default]),
      }));
      assert.ok(playback.duration >= 30 && playback.duration <= 45);
      assert.equal(new URL(playback.source).origin, new URL(page.url()).origin);
      assert.deepEqual(playback.captions, [["bn", language === "bn"], ["en", language === "en"]]);
      const captions = await page.request.get(`/media/sharebite-walkthrough.${language}.vtt`);
      assert.ok(captions.ok());
      assert.match(await captions.text(), /^WEBVTT/);
      const bounds = await dialog.boundingBox();
      assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width);
      assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= height);
      if (width === 320) await page.keyboard.press("Escape");
      else await dialog.getByTestId("close-hero-video").click();
      await dialog.waitFor({ state: "detached" });
      assert.ok(await opener.evaluate(button => button === document.activeElement));
      assert.notEqual(await page.evaluate(() => document.body.style.overflow), "hidden");
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    }
    const src = await image.getAttribute("src");
    await page.clock.install();
    await page.clock.fastForward(18_000);
    assert.equal(await hero.getByTestId("hero-story-media").locator("img").count(), 1);
    assert.equal(await image.getAttribute("src"), src, "The hero stays on the same photo");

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
      assert.ok(Math.abs(imageBounds.x - (width - imageBounds.width) / 2) < 2, "Keep the desktop photo centred");
      const headings = language === "bn"
        ? ["কিউআর দিয়ে হস্তান্তর নিশ্চিত করুন", "সংগ্রহের সময়সীমা ও অগ্রগতি দেখুন"]
        : ["Confirm handovers with QR", "See pickup deadlines and progress"];
      for (const name of headings) {
        await page.locator("#how-it-works").getByRole("heading", { name, exact: true }).waitFor();
      }
    }
    if (width === 320) {
      const actions = [
        hero.getByRole("link", { name: uiLabel("Join ShareBite", language), exact: true }),
        hero.getByRole("button", { name: uiLabel("Watch demo", language), exact: true }),
      ];
      for (const action of actions) {
        const bounds = await action.boundingBox();
        assert.ok(bounds && bounds.height >= 44 && bounds.y >= 0 && bounds.y + bounds.height <= height,
          `Both hero actions fit on the first screen at ${width} × ${height} (${language})`);
      }
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `.local-postgres/hero-story/hero-${width}-${language}.png` });

    const gallery = page.getByTestId("rescue-photo-strip").filter({ visible: true });
    assert.equal(await gallery.locator("figure").count(), galleryPhotos.length);
    for (const photo of galleryPhotos) {
      const photograph = gallery.getByRole("img", { name: uiLabel(photo.alt, language), exact: true });
      await photograph.scrollIntoViewIfNeeded();
      await photograph.evaluate(img => img.decode());
      assert.equal(await photograph.getAttribute("loading"), "lazy");
      await gallery.getByText(uiLabel(photo.label, language), { exact: true }).waitFor();
    }
    if (width === 390 || width === 1440) {
      await gallery.screenshot({ path: `.local-postgres/hero-story/gallery-${width}.png` });
    }

    const creditLink = page.locator("footer").getByRole("link", { name: uiLabel("AI image credits", language), exact: true });
    assert.equal(await creditLink.getAttribute("href"), "/images/hero/CREDITS.md");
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
