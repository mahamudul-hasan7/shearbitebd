import assert from "node:assert/strict";
import test from "node:test";
import { ACTIVE_CLAIM_STATUSES, CLAIM_FILTERS } from "../src/features/claims/types";
import { DONATION_TABS, matchesDonationTab } from "../src/features/donations/donation-management";
import { selectActiveDonation } from "../src/features/donor-dashboard/active-donation";
import { incidentStatusLabel, isOpenReport } from "../src/features/incidents/incident-status";
import { IncidentStatus } from "../src/lib/constants/domain";
import { ClaimStatus, DonationStatus } from "../src/lib/constants/statuses";
import { translateUiText } from "../src/lib/i18n/ui-text";

test("each post has one specific tab and the active tab matches the dashboard", () => {
  for (const status of Object.values(DonationStatus)) {
    const tabs = DONATION_TABS.filter(tab => tab.key !== "all" && matchesDonationTab(status, tab.key));
    assert.equal(tabs.length, 1, status);
    const current = selectActiveDonation([{ status, createdAt: "2026-01-01T12:00:00Z" }]);
    assert.equal(!!current, tabs[0].key === "active", status);
  }
  assert.ok(matchesDonationTab(DonationStatus.DISPUTED, "review"));
  assert.ok(matchesDonationTab(DonationStatus.DISTRIBUTED, "completed"));
  assert.ok(matchesDonationTab(DonationStatus.CANCELLED, "archived"));
  assert.ok(matchesDonationTab(DonationStatus.EXPIRED, "archived"));
});

test("an NGO can find held claims without counting them as active", () => {
  assert.equal(ACTIVE_CLAIM_STATUSES.has(ClaimStatus.DISPUTED), false);
  assert.equal(CLAIM_FILTERS.find(tab => tab.value === ClaimStatus.DISPUTED)?.labelBn, "পর্যালোচনাধীন");
});

test("incident status labels use localized text in the details and review history", () => {
  const cases = [
    [IncidentStatus.SUBMITTED, "অভিযোগ জমা হয়েছে", true],
    [IncidentStatus.UNDER_REVIEW, "পর্যালোচনাধীন", true],
    [IncidentStatus.RESOLVED, "সমাধান হয়েছে", false],
    [IncidentStatus.CLOSED, "বন্ধ করা হয়েছে", false],
  ] as const;
  for (const [status, label, open] of cases) {
    const text = translateUiText("bn", incidentStatusLabel(status));
    assert.equal(text, label);
    assert.equal(translateUiText("bn", "Incident report · {0}", text), "সমস্যার তথ্য · " + label);
    assert.notEqual(translateUiText("en", incidentStatusLabel(status)), status);
    assert.equal(isOpenReport(status), open);
  }
});
