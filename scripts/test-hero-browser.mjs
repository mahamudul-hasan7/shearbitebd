import assert from "node:assert/strict";
import { mkdir, readFile, stat } from "node:fs/promises";
import { chromium } from "playwright";
import { uiLabel } from "../tests/ui-labels.mjs";

const baseURL = process.env.BASE_URL || "http://127.0.0.1:3000";
const demoUrl = "https://www.youtube.com/watch?v=AeFXIYDxsCQ";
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
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/", { waitUntil: "networkidle" });
    await page.waitForFunction(lang => document.documentElement.lang === lang, language);

    const hero = page.locator(width < 1024 ? "#mobile-home" : "#hero");
    const media = hero.getByTestId("hero-story-media");
    const image = media.locator("img[data-active]");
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
      assert.ok(Math.abs(imageBounds.x - (width - imageBounds.width) / 2) < 2, "Keep the desktop photo centred");
      const headings = language === "bn"
        ? ["কিউআর দিয়ে হস্তান্তর নিশ্চিত করুন", "সংগ্রহের সময়সীমা ও অগ্রগতি দেখুন"]
        : ["Confirm handovers with QR", "See pickup deadlines and progress"];
      for (const name of headings) {
        await page.locator("#how-it-works").getByRole("heading", { name, exact: true }).waitFor();
      }
    }
    const processHref = width < 1024 ? "#mobile-process" : "#how-it-works";
    const processLabel = width < 1024 ? "How sharing works" : "See How It Works";
    const processLink = hero.getByRole("link", { name: uiLabel(processLabel, language), exact: true });
    assert.equal(await processLink.getAttribute("href"), demoUrl);
    assert.equal(await processLink.getAttribute("target"), "_blank");
    assert.equal(await page.locator(processHref).count(), 1);
    if (width === 320) {
      const actions = [
        hero.getByRole("link", { name: uiLabel("Join ShareBite", language), exact: true }),
        processLink,
      ];
      for (const action of actions) {
        const bounds = await action.boundingBox();
        assert.ok(bounds && bounds.height >= 44 && bounds.y >= 0 && bounds.y + bounds.height <= height,
          `Both hero actions fit on the first screen at ${width} × ${height} (${language})`);
      }
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `.local-postgres/hero-story/hero-${width}-${language}.png` });
    if (width === 320 || width === 1440) {
      await context.route(demoUrl, route => route.fulfill({ contentType: "text/html", body: "<title>ShareBite demo</title>" }));
      const [videoTab] = await Promise.all([context.waitForEvent("page"), processLink.click()]);
      await videoTab.waitForURL(demoUrl);
      assert.equal(page.url(), new URL("/", baseURL).href);
      await videoTab.close();
    }

    if ((width === 320 && language === "bn") || width === 1440) {
      await page.clock.install();
      const pause = hero.getByRole("button", { name: uiLabel("Pause slideshow", language), exact: true });
      const play = hero.getByRole("button", { name: uiLabel("Play slideshow", language), exact: true });
      await pause.click();
      await page.clock.fastForward(8000);
      assert.equal(await image.getAttribute("alt"), uiLabel(leadPhoto.alt, language), "Pause keeps the current image");
      await play.click();

      const nextPhotos = width === 1440 ? [...galleryPhotos, leadPhoto] : galleryPhotos.slice(0, 1);
      for (const photo of nextPhotos) {
        await page.clock.fastForward(7000);
        await media.getByRole("img", { name: uiLabel(photo.alt, language), exact: true }).waitFor();
        await image.evaluate(img => img.decode());
        assert.ok(await media.locator("img").count() <= 2, "Only the current and transition images are mounted");
      }

      await page.emulateMedia({ reducedMotion: "reduce" });
      await pause.waitFor({ state: "hidden" });
      const reducedMotionPhoto = await image.getAttribute("alt");
      await page.clock.fastForward(8000);
      assert.equal(await image.getAttribute("alt"), reducedMotionPhoto, "Reduced motion stops autoplay");
    }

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
