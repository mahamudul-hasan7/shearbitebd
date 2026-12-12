import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { uiLabel } from "./ui-labels.mjs";

export async function runRoleUiChecks(h) {
  const {
    base,
    login,
    newDonation,
    request,
    deliveredRescue,
    saveReceipt,
    distribute,
    distributionInput,
  } = h;
  const artifacts = ".local-postgres/role-ui";
  await mkdir(artifacts, { recursive: true });
  const received = await deliveredRescue();
  await saveReceipt(received);
  assert.equal(
    (await distribute(received, await distributionInput(received))).status,
    201,
  );
  const posted = await newDonation(received.donor);
  assert.equal(posted.response.status, 201);
  const reserved = await request("/api/claims", {
    cookie: received.ngo,
    method: "POST",
    body: { donationId: posted.body.donation.id },
  });
  assert.equal(reserved.status, 201);
  const claim = (await reserved.json()).claim;
  assert.equal(
    (
      await request("/api/dispatches", {
        cookie: received.volunteer,
        method: "POST",
        body: { claimId: claim.id },
      })
    ).status,
    200,
  );
  const active = { ...received, claim, donation: posted.body.donation };
  const cookies = {
    donor: (await login("DONOR")).cookie,
    ngo: (await login("NGO")).cookie,
    volunteer: active.volunteer,
  };
  const palettes = {
    donor: {
      accent: "#047857",
      rgb: "rgb(4, 120, 87)",
      sidebar: "rgb(11, 52, 46)",
      label: "Donor",
    },
    ngo: {
      accent: "#2854ce",
      rgb: "rgb(40, 84, 206)",
      sidebar: "rgb(19, 39, 78)",
      label: "NGO",
    },
    volunteer: {
      accent: "#bc480c",
      rgb: "rgb(188, 72, 12)",
      sidebar: "rgb(56, 37, 31)",
      label: "Rider",
    },
  };
  const routes = {
    donor: [
      "/donor/dashboard",
      "/donor/donations",
      "/donor/donations/new",
      "/donor/profile",
      "/donor/addresses",
      "/donor/notifications",
      "/donor/settings",
      "/donor/support",
      `/donor/donations/${active.donation.id}`,
      `/donor/donations/${active.donation.id}/tracking`,
    ],
    ngo: [
      "/ngo/dashboard",
      "/ngo/claims",
      "/ngo/discover",
      "/ngo/requests/new",
      "/ngo/profile",
      "/ngo/addresses",
      "/ngo/notifications",
      "/ngo/settings",
      "/ngo/support",
      `/ngo/claims/${active.claim.id}`,
      `/ngo/claims/${received.claim.id}/confirm-delivery`,
      `/ngo/claims/${received.claim.id}/distribution`,
    ],
    volunteer: [
      "/volunteer/dashboard",
      "/volunteer/dispatches",
      "/volunteer/history",
      "/volunteer/id-card",
      "/volunteer/notifications",
      `/volunteer/missions/mission-${active.claim.id}`,
    ],
  };
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
      : { channel: process.env.PLAYWRIGHT_CHANNEL || undefined }),
  });
  const layouts = [],
    runtime = [],
    contexts = [],
    semantics = [];
  function contrastWhite(rgb) {
    const channels = rgb
      .match(/\d+/g)
      .map((n) => Number(n) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return (
      1.05 /
      (channels[0] * 0.2126 +
        channels[1] * 0.7152 +
        channels[2] * 0.0722 +
        0.05)
    );
  }
  async function check(page, role, language, width, path) {
    await page.goto(path, { waitUntil: "networkidle" });
    await page.locator(`[data-portal-shell="${role}"]`).waitFor();
    await page
      .locator("header [data-role-badge]")
      .filter({ visible: true })
      .waitFor();
    assert.equal(
      await page
        .locator("header [data-role-badge]")
        .filter({ visible: true })
        .count(),
      1,
      `${role} header identity`,
    );
    assert.equal(
      await page
        .locator("header [data-role-badge]")
        .filter({ visible: true })
        .innerText(),
      uiLabel(palettes[role].label, language),
    );
    const state = await page
      .locator(`[data-portal-shell="${role}"]`)
      .evaluate((root) => {
        const s = getComputedStyle(root);
        return {
          accent: s.getPropertyValue("--role-accent").trim(),
          success: s.getPropertyValue("--success").trim(),
          danger: s.getPropertyValue("--danger").trim(),
          warning: s.getPropertyValue("--warning").trim(),
          brand: s.getPropertyValue("--brand-700").trim(),
        };
      });
    assert.equal(state.accent, palettes[role].accent);
    semantics.push(state);
    const overflow = await page.evaluate(() =>
      [...document.querySelectorAll("main *")]
        .filter(
          (node) =>
            node.getClientRects().length &&
            node.getBoundingClientRect().right > innerWidth + 1,
        )
        .map((node) => ({
          tag: node.tagName,
          className: node.className?.baseVal ?? node.className,
          text: node.textContent?.trim().slice(0, 80),
          width: node.getBoundingClientRect().width,
          right: node.getBoundingClientRect().right,
        }))
        .slice(0, 30),
    );
    if (overflow.length)
      await writeFile(
        artifacts + "/overflow.json",
        JSON.stringify({ role, language, width, path, overflow }, null, 2),
      );
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
      `${role} ${language} ${width} ${path} overflow`,
    );
    assert.equal(
      await page
        .locator("main")
        .getByText(/Application error|client-side exception/)
        .count(),
      0,
    );
    for (const button of await page
      .locator('main [data-ui="button"][data-variant="primary"]')
      .filter({ visible: true })
      .all()) {
      const color = await button.evaluate((node) => ({
        bg: getComputedStyle(node).backgroundColor,
        image: getComputedStyle(node).backgroundImage,
        text: getComputedStyle(node).color,
      }));
      assert.ok(
        color.bg === palettes[role].rgb,
        `${path} primary uses ${role}: ${color.bg}`,
      );
      assert.equal(color.text, "rgb(255, 255, 255)");
      assert.equal(
        color.image,
        "none",
        "Portal primary actions use a solid role accent",
      );
    }
    if (path.endsWith("/dashboard")) {
      const meals = page.locator('[data-stat="meals"] > p').first();
      await meals.waitFor();
      assert.equal(
        (await meals.textContent()).trim(),
        (10).toLocaleString(language === "bn" ? "bn-BD" : "en-BD"),
      );
      assert.ok(contrastWhite(palettes[role].rgb) >= 4.5);
      const switcher = page.getByTestId("demo-role-switcher");
      const demoToggle = switcher.getByTestId("demo-role-toggle");
      assert.equal(await page.locator(':is(header, aside) [data-testid="demo-role-toggle"]').count(), 0);
      assert.equal(await demoToggle.count(), 1);
      assert.equal(await demoToggle.getAttribute("aria-label"), uiLabel("Quick Switch", language));
      const toggleBox = await demoToggle.boundingBox();
      const rightGap = width - toggleBox.x - toggleBox.width;
      assert.ok(rightGap >= 8 && rightGap <= 20, "Quick Switch stays close to the right edge");
      if (width >= 1024) {
        const side = await page.locator("aside").first().boundingBox();
        const search = await page.locator("header input").first().boundingBox();
        assert.ok(search.width > 44 && search.x >= side.x + side.width);
        const bottomGap = page.viewportSize().height - toggleBox.y - toggleBox.height;
        assert.ok(bottomGap >= 8 && bottomGap <= 20);
      } else {
        const dock = await page.getByTestId("mobile-bottom-nav").boundingBox();
        if (width >= 660) {
          assert.ok(toggleBox.x >= dock.x + dock.width + 4, "Quick Switch sits beside the dock");
          assert.ok(Math.abs(toggleBox.y + toggleBox.height / 2 - dock.y - dock.height / 2) < 3);
        } else {
          const gap = dock.y - toggleBox.y - toggleBox.height;
          assert.ok(gap >= 4 && gap <= 24, "Quick Switch clears the bottom navigation");
        }
        assert.equal(toggleBox.width, 44);
        assert.equal(toggleBox.height, 44);
      }
      await demoToggle.click();
      const panel = switcher.getByRole("group", { name: uiLabel("Demo roles", language) });
      await panel.waitFor();
      assert.equal(await panel.getByRole("button").count(), 4);
      assert.equal(await panel.locator("[aria-current]").innerText(), uiLabel(palettes[role].label, language));
      const panelBox = await panel.boundingBox();
      assert.ok(panelBox.y >= 0 && panelBox.y + panelBox.height <= toggleBox.y);
      assert.ok(panelBox.x >= 0 && panelBox.x + panelBox.width <= width);
      await page.keyboard.press("Escape");
      await panel.waitFor({ state: "hidden" });
      assert.ok(await demoToggle.evaluate(el => document.activeElement === el));
      const metric = page.locator('[data-stat="meals"]');
      assert.deepEqual(await metric.evaluate(el => {
        const style = getComputedStyle(el);
        return [style.backgroundColor, style.backgroundImage, style.backdropFilter];
      }), ["rgb(255, 255, 255)", "none", "none"], "Metrics have opaque white surfaces");
      assert.match(await page.locator("header").first().evaluate(el => getComputedStyle(el).backdropFilter), /blur\(/);
      const activeCard = page.locator('[data-testid="donor-active-donation"], [data-claim-id][data-status], [data-testid="rider-mission-focus"]').first();
      await activeCard.waitFor();
      assert.match(await activeCard.evaluate(el => getComputedStyle(el).backgroundImage), /linear-gradient/);
      if (width >= 1024) {
        const selected = page
          .getByRole("navigation", {
            name: uiLabel("Account sidebar", language),
          })
          .locator('[aria-current="page"]');
        assert.equal(await selected.count(), 1);
        assert.equal(
          await page
            .getByTestId("sidebar-nav-selection")
            .evaluate((el) => getComputedStyle(el).backgroundColor),
          "rgba(255, 255, 255, 0.14)",
        );
        assert.equal(
          await selected.evaluate((el) => getComputedStyle(el).color),
          "rgb(255, 255, 255)",
        );
        assert.equal(
          await page
            .locator("aside")
            .first()
            .evaluate((el) => getComputedStyle(el).backgroundColor),
          palettes[role].sidebar,
        );
      }
    }
    layouts.push({ role, language, width, path });
    if (width === 390 || width === 1440) {
      if (
        path.endsWith("/dashboard") ||
        path.endsWith("/profile") ||
        path.endsWith("/history") ||
        path.endsWith("/notifications")
      ) {
        await page.evaluate(() =>
          window.scrollTo({ top: 0, behavior: "instant" }),
        );
        await page.screenshot({
          path: `${artifacts}/${role}-${path.split("/").at(-1)}-${language}-${width}.png`,
          fullPage: true,
          animations: "disabled",
          style: "* { content-visibility:visible!important; }",
        });
      }
    }
  }
  try {
    for (const language of ["en", "bn"]) {
      for (const role of process.env.ROLE_UI_SCOPE
        ? process.env.ROLE_UI_SCOPE.split(",")
        : ["donor", "ngo", "volunteer"]) {
        const context = await browser.newContext({
          baseURL: base,
          viewport: { width: 390, height: 1000 },
          timezoneId: "Asia/Dhaka",
        });
        contexts.push(context);
        await context.addInitScript(
          (lang) => localStorage.setItem("sharebite_preferred_lang", lang),
          language,
        );
        const [name, value] = cookies[role].split("=");
        await context.addCookies([
          { name, value, url: base, httpOnly: true, sameSite: "Lax" },
        ]);
        const page = await context.newPage();
        page.on("pageerror", (error) =>
          runtime.push({ role, language, message: error.message }),
        );
        for (const width of [320, 390, 1440]) {
          await page.setViewportSize({ width, height: 1000 });
          for (const path of routes[role])
            await check(page, role, language, width, path);
        }
        for (const width of [768, 1024]) {
          await page.setViewportSize({ width, height: 1000 });
          await check(page, role, language, width, `/${role}/dashboard`);
        }
        await page.setViewportSize({ width: 320, height: 844 });
        await page.goto(`/${role}/dashboard`, { waitUntil: "networkidle" });
        await page
          .getByRole("button", {
            name: uiLabel("Open mobile navigation menu", language),
            exact: true,
          })
          .click();
        const drawer = page.getByRole("dialog", {
          name: uiLabel("Account navigation", language),
          exact: true,
        });
        await drawer.waitFor();
        assert.equal(
          await drawer
            .locator("[data-role-badge]")
            .getAttribute("data-role-badge"),
          role,
        );
        assert.equal(
          await drawer.evaluate((el) =>
            getComputedStyle(el).getPropertyValue("--role-accent").trim(),
          ),
          palettes[role].accent,
        );
        assert.equal(
          await drawer.evaluate((el) => el.scrollWidth > el.clientWidth),
          false,
        );
        assert.equal(await drawer.getByTestId("demo-role-toggle").count(), 0);
        await page.keyboard.press("Escape");
        await drawer.waitFor({ state: "hidden" });
        assert.equal(
          await page
            .getByRole("button", {
              name: uiLabel("Open mobile navigation menu", language),
              exact: true,
            })
            .evaluate((el) => el === document.activeElement),
          true,
        );
        await page.goto(
          role === "volunteer" ? "/volunteer/dispatches" : `/${role}/profile`,
          { waitUntil: "networkidle" },
        );
        await page.emulateMedia({ reducedMotion: "reduce" });
        const button = page
          .locator('main [data-ui="button"]')
          .filter({ visible: true })
          .first();
        await button.waitFor();
        assert.equal(
          await button.evaluate(
            (el) => getComputedStyle(el).transitionDuration,
          ),
          "0s",
        );
        // Role identity also stays visible while changing language on a live page.
        await page
          .getByRole("button", {
            name: language === "en" ? "বাংলা" : "EN",
            exact: true,
          })
          .filter({ visible: true })
          .click();
        await page
          .locator("header [data-role-badge]")
          .filter({ visible: true })
          .getByText(
            uiLabel(palettes[role].label, language === "en" ? "bn" : "en"),
            { exact: true },
          )
          .waitFor();
        console.log(
          `Role UI ${role} ${language}: responsive pages, identity and drawer passed.`,
        );
        await context.close();
      }
    }
    for (const key of ["success", "warning", "danger", "brand"])
      assert.equal(
        new Set(semantics.map((x) => x[key])).size,
        1,
        key + " keeps the same semantic meaning across roles",
      );
    assert.deepEqual(runtime, []);
    await writeFile(
      artifacts + "/results.json",
      JSON.stringify(
        {
          layouts,
          runtime,
          palettes,
          checks: [
            "persistent role identity",
            "role accent primary actions",
            "contrast >= 4.5:1",
            "semantic colours preserved",
            "mobile drawer and focus",
            "bottom-right Quick Switch and active role",
            "language switch",
            "reduced motion",
          ],
        },
        null,
        2,
      ),
    );
    console.log(
      `Role UI: ${layouts.length} layouts; all three roles, common page patterns, contrast, identities, drawer focus and semantic colours passed.`,
    );
  } catch (error) {
    for (const context of contexts)
      for (const page of context.pages())
        if (!page.isClosed()) {
          await page
            .screenshot({
              path: `${artifacts}/failure-${new URL(page.url()).pathname.replaceAll("/", "-")}.png`,
              fullPage: true,
            })
            .catch(() => {});
          await writeFile(
            artifacts + "/failure.txt",
            (await page.locator("body").innerText()) + "\n" + page.url(),
          ).catch(() => {});
        }
    throw error;
  } finally {
    await browser.close();
  }
}
