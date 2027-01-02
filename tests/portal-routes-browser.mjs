import assert from "node:assert/strict";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

// Discover page files so adding a portal route also adds it to the smoke test.
export async function checkPortalRoutes({
  base,
  login,
  prisma,
  assignedRescue,
  deliveredRescue,
  saveReceipt,
  newDonation,
  publishedRequest,
}) {
  const out = ".local-postgres/portal-routes";
  await mkdir(out, { recursive: true });
  for (const [ownerId, latitude] of [
    ["test-NGO", 23.79],
    ["test-DONOR", 23.78],
  ])
    await prisma.address.updateMany({
      where: { ownerId },
      data: { latitude, longitude: 90.42 },
    });
  const trip = await assignedRescue();
  const receipt = await deliveredRescue();
  const distribution = await deliveredRescue();
  await saveReceipt(distribution);
  const open = (
    await newDonation(trip.donor, { title: "Community food packs" })
  ).body.donation;
  const foodRequest = await publishedRequest(trip.ngo);
  const cookies = {
    donor: trip.donor,
    ngo: trip.ngo,
    volunteer: trip.volunteer,
    admin: (await login("ADMIN")).cookie,
  };
  const files = await readdir("src/app", { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  });
  const results = [],
    issues = [];
  try {
    for (const [role, cookie] of Object.entries(cookies)) {
      const paths = files
        .map((f) => f.replaceAll("\\", "/"))
        .filter(
          (f) =>
            f.startsWith("(" + role + ")/" + role + "/") &&
            f.endsWith("/page.tsx"),
        )
        .map((f) => f.slice(role.length + 2, -9))
        .sort();
      assert.ok(paths.length, role);
      for (const [width, height, language] of [
        [1366, 768, "en"],
        [390, 844, "bn"],
      ]) {
        const context = await browser.newContext({
          baseURL: base,
          viewport: { width, height },
          isMobile: width < 768,
          hasTouch: width < 768,
          timezoneId: "Asia/Dhaka",
        });
        const [name, value] = cookie.split("=");
        await context.addCookies([
          { name, value, url: base, httpOnly: true, sameSite: "Lax" },
        ]);
        await context.addInitScript(
          (l) => localStorage.setItem("sharebite_preferred_lang", l),
          language,
        );
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        page.on("pageerror", (error) =>
          issues.push([page.url(), width, error.message]),
        );
        page.on("response", (res) => {
          if (
            res.url().startsWith(base + "/api/") &&
            res.status() >= 400 &&
            !res.url().includes("/api/routing")
          )
            issues.push([page.url(), width, res.status(), res.url()]);
        });
        for (const pattern of paths) {
          const id = pattern.endsWith("confirm-delivery")
            ? receipt.claim.id
            : pattern.endsWith("distribution")
              ? distribution.claim.id
              : trip.claim.id;
          const path =
            pattern
              .replace("[claimId]", id)
              .replace("[missionId]", "mission-" + trip.claim.id)
              .replace(
                "[donationId]",
                role === "ngo" ? open.id : trip.donation.id,
              )
              .replace("[ngoId]", trip.claim.ngoProfileId)
              .replace("[requestId]", foodRequest.id) +
            (pattern.endsWith("submitted") ? "?id=" + foodRequest.id : "");
          const expected =
            {
              "/admin": "/admin/dashboard",
              "/admin/accounts": "/admin/verifications",
            }[pattern] || path.split("?")[0];
          try {
            const response = await page.goto(path, {
              waitUntil: "domcontentloaded",
              timeout: 20000,
            });
            assert.equal(response.status(), 200);
            await page.locator("main h1").first().waitFor();
            await page.waitForFunction(
              (lang) => document.documentElement.lang === lang,
              language,
            );
            await page.evaluate(() => document.fonts.ready);
            await page.waitForTimeout(440);
            await page.waitForFunction(
              () =>
                !/loading workspace|লোড হচ্ছে/i.test(
                  document.querySelector("main")?.innerText || "",
                ),
            );
            assert.equal(new URL(page.url()).pathname, expected);
            const info = await page.evaluate(() => {
              const main = document.querySelector("main");
              const toggle = document.querySelector(
                '[data-testid="demo-role-toggle"]',
              );
              const rect = toggle?.getBoundingClientRect();
              const header = toggle?.closest("header")?.getBoundingClientRect();
              const dock = document
                .querySelector('[data-testid="mobile-bottom-nav"]')
                ?.getBoundingClientRect();
              return {
                title: main.querySelector("h1")?.innerText,
                text: main.innerText.slice(0, 110),
                zoom: Number(getComputedStyle(document.documentElement).zoom),
                overflow: document.documentElement.scrollWidth - innerWidth,
                demo: document.querySelectorAll("[data-demo=true]").length,
                switchVisible: !!rect?.width,
                misplaced:
                  !!rect?.width &&
                  (rect.right > innerWidth + 1 ||
                    rect.x < innerWidth / 2 ||
                    (header ? rect.y < header.top || rect.bottom > header.bottom : rect.y < innerHeight / 2) ||
                    rect.bottom > innerHeight ||
                    (dock?.width &&
                      rect.bottom > dock.y &&
                      rect.x < dock.right)),
              };
            });
            results.push({ pattern, width, language, ...info });
            assert.ok(info.title);
            if (role !== "admin" && pattern.endsWith("/dashboard")) {
              const identity = page.locator("main h1");
              assert.equal(
                await identity
                  .locator("[data-role-badge]")
                  .getAttribute("data-role-badge"),
                role,
              );
              assert.ok(
                (await identity.locator("span[title]").innerText()).trim(),
              );
              assert.doesNotMatch(info.title, /welcome|স্বাগতম/i);
              assert.equal(
                await page.locator("header [data-role-badge]:visible").count(),
                1,
              );
            }
            assert.equal(info.zoom, width < 768 ? 0.8 : 1);
            assert.ok(info.overflow <= 1, JSON.stringify(info));
            assert.equal(info.demo, 0);
            assert.ok(!info.misplaced, JSON.stringify(info));
            assert.doesNotMatch(
              info.text,
              /application error|could not load|page not found|খুঁজে পাওয়া যায়নি|লোড করা যায়নি/i,
            );
            if (
              pattern.endsWith("dashboard") ||
              pattern.includes("tracking") ||
              pattern.endsWith("[claimId]")
            )
              await page.screenshot({
                path: out + "/" + pattern.replaceAll("/", "-") + width + ".png",
                animations: "disabled",
              });
          } catch (error) {
            issues.push([pattern, width, error.message.slice(0, 310)]);
          }
        }
        await context.close();
        console.log(
          role,
          width,
          paths.length,
          "routes",
          issues.length,
          "issues",
        );
        await writeFile(
          out + "/results.json",
          JSON.stringify({ results, issues }, null, 2),
        );
      }
    }
  } finally {
    await browser.close();
  }
  console.log("Checked", results.length, "portal layouts");
  assert.deepEqual(issues, []);
}
