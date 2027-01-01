import assert from "node:assert/strict";
import { chromium } from "playwright";
import { uiLabel } from "./ui-labels.mjs";

export async function runTeamRecoveryChecks({ base, prisma, request, login, secondLogin, newDonation, deliveredRescue, saveReceipt }) {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
      : { channel: process.env.PLAYWRIGHT_CHANNEL || undefined }),
  });
  const errors = [];
  async function portal(cookie, width, language) {
    const context = await browser.newContext({ baseURL: base, viewport: { width, height: 850 } });
    await context.addInitScript(lang => localStorage.setItem("sharebite_preferred_lang", lang), language);
    const [name, value] = cookie.split("=");
    await context.addCookies([{ name, value, url: base, httpOnly: true, sameSite: "Lax" }]);
    const page = await context.newPage();
    page.on("pageerror", error => errors.push(error.message));
    page.setDefaultTimeout(12000);
    return page;
  }
  async function fit(page) {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, page.url());
  }
  const button = (page, name, language = "en") => page.getByRole("button", { name: uiLabel(name, language), exact: true });
  const team = "/ngo/team";
  const load = (page, url) => page.goto(url, { waitUntil: "networkidle" });
  const memberEmail = "second-ngo@example.test";
  try {
    const r = await deliveredRescue();
    await saveReceipt(r);
    const { body: { donation } } = await newDonation(r.donor, { title: "Fresh team meal" });
    const owner = await portal(r.ngo, 1280, "en");
    const member = await portal(await secondLogin("NGO"), 320, "bn");
    await load(owner, team);
    for (const role of ["VIEWER", "COORDINATOR", "FIELD_STAFF"]) {
      await owner.locator("main form input:not([type=email])").first().fill("Team member");
      await owner.locator("main form input[type=email]").fill(memberEmail);
      await owner.locator("main form select").selectOption(role);
      await button(owner, "Send invitation").click();
      await owner.getByText(memberEmail, { exact: true }).waitFor();
      await load(member, team);
      await button(member, "Accept invitation", "bn").click();
      await member.getByText(uiLabel("Team rescues", "bn"), { exact: true }).waitFor();
      await fit(member);
      assert.equal(await member.locator("main details summary").count() > 0, role === "COORDINATOR");
      assert.equal(await member.locator('input[name="meals"]').count(), role === "FIELD_STAFF" ? 1 : 0);
      if (role === "COORDINATOR") {
        await member.locator("details summary").filter({ hasText: donation.title }).click();
        await button(member, "Claim for this team", "bn").click();
        await member.getByText(uiLabel("Claim confirmed", "bn"), { exact: true }).first().waitFor();
        const claim = await prisma.claim.findFirstOrThrow({ where: { donationId: donation.id } });
        assert.equal(claim.ngoProfileId, r.claim.ngoProfileId);
      }
      if (role === "FIELD_STAFF") {
        await member.locator('input[name="meals"]').fill("8");
        await member.locator('input[name="people"]').fill("4");
        await member.locator('input[name="consent"]').check();
        await button(member, "Record distribution", "bn").click();
        await member.getByText(uiLabel("Distribution recorded", "bn"), { exact: true }).first().waitFor();
        const row = await prisma.distributionRecord.findUniqueOrThrow({ where: { claimId: r.claim.id } });
        assert.equal(row.mealsDistributed, 8);
        assert.equal(row.beneficiariesServed, 4);
        assert.equal(row.recordedByUserId, "second-NGO");
      }
      await button(owner, "Remove Team member").click();
      const remove = owner.locator("dialog[open] button[data-hold]");
      await remove.click();
      assert.equal(await remove.getAttribute("data-hold"), "again");
      await remove.click();
      await owner.getByText(memberEmail, { exact: true }).waitFor({ state: "hidden" });
      console.log(role + " invitation, scoped actions and removal passed.");
    }
    const email = "donor@example.test";
    const response = await request("/api/auth/recovery-request", { method: "POST", body: { email } });
    assert.equal(response.status, 200);
    const admin = await portal((await login("ADMIN")).cookie, 390, "en");
    await load(admin, "/admin/reports?tab=support&category=RECOVERY");
    assert.equal(await button(admin, "Recovery only").getAttribute("aria-pressed"), "true");
    const item = admin.locator("li").filter({ hasText: email });
    await button(item, "Reply").click();
    await item.locator("textarea").fill("Contact confirmed in this test.");
    await fit(admin);
    await item.locator("input[name=contacted]").check();
    await button(item, "Reply and resolve").click();
    await item.waitFor({ state: "hidden" });
    await button(admin, "Resolved").click();
    await item.getByText("Contact confirmed in this test.").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
