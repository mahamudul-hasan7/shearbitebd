import assert from "node:assert/strict";
import { test } from "node:test";
import {
  missionNavigation,
  currentMissionHref,
  focusedPortalPath,
  selectedNavigationHref,
} from "../src/components/navigation/navigation-state";

test("nested pages select one most-specific menu item while explicit sections retain priority", () => {
  const items = [
    { href: "/ngo/dashboard" },
    { href: "/ngo/discover" },
    { href: "/ngo/discover/map" },
    { href: "/ngo/claims" },
  ];
  assert.equal(
    selectedNavigationHref(items, "/ngo/discover/map", "/ngo/discover/map"),
    "/ngo/discover/map",
  );
  assert.equal(
    selectedNavigationHref(items, "/ngo/claims/abc", "/ngo/claims/abc"),
    "/ngo/claims",
  );
  assert.equal(
    selectedNavigationHref(items, "/ngo/discover", "/ngo/donations/abc"),
    "/ngo/discover",
  );
  assert.equal(
    selectedNavigationHref(items, "/ngo/discovery", "/ngo/discovery"),
    undefined,
  );
});

test("sidebar, search and mobile shortcuts use the current assignment even without an open mission card", () => {
  assert.equal(currentMissionHref(undefined), "/volunteer/missions/current");
  assert.equal(currentMissionHref(null), "/volunteer/dispatches#dispatch-duty");
  assert.equal(currentMissionHref("mission-abc"), "/volunteer/missions/mission-abc");
});

test("assigned mission navigation uses its real route without selecting the dashboard anchor", () => {
  const original = [
    { href: "/volunteer/dashboard" },
    { href: "/volunteer/dashboard#active-mission" },
  ];
  const items = missionNavigation(original, "/volunteer/missions/mission-abc");
  assert.equal(
    selectedNavigationHref(
      items,
      original[1].href,
      "/volunteer/missions/mission-abc",
    ),
    items[1].href,
  );
  assert.equal(
    selectedNavigationHref(items, original[0].href, original[0].href),
    original[0].href,
  );
  assert.equal(original[1].href, "/volunteer/dashboard#active-mission");
});

test("persistent bottom nav stays visible on detail, tracking, claim, and mission routes", () => {
  const persistent = [
    "/donor/dashboard",
    "/donor/donations",
    "/donor/donations/don-123",
    "/donor/donations/don-123/tracking",
    "/donor/notifications",
    "/donor/profile",
    "/donor/support",
    "/ngo/dashboard",
    "/ngo/discover",
    "/ngo/claims",
    "/ngo/claims/clm-123",
    "/ngo/notifications",
    "/ngo/profile",
    "/ngo/impact",
    "/ngo/support",
    "/volunteer/dashboard",
    "/volunteer/dispatches",
    "/volunteer/missions/m-123",
    "/volunteer/history",
    "/volunteer/notifications",
    "/volunteer/id-card",
    "/volunteer/support",
  ];
  for (const path of persistent) {
    assert.equal(focusedPortalPath(path), false, `Expected nav visible on ${path}`);
  }
});

test("focus mode hides bottom nav on create, edit, map, distribution, delivery, and report-issue routes", () => {
  const focused = [
    "/donor/donations/new",
    "/donor/donations/don-123/edit",
    "/donor/donations/don-123/report-issue",
    "/donor/profile/edit",
    "/ngo/requests/new",
    "/ngo/discover/map",
    "/ngo/claims/clm-123/distribution",
    "/ngo/claims/clm-123/confirm-delivery",
    "/ngo/claims/clm-123/report-issue",
    "/ngo/profile/edit",
    "/volunteer/missions/m-123/report-issue",
  ];
  for (const path of focused) {
    assert.equal(focusedPortalPath(path), true, `Expected nav hidden on ${path}`);
  }
});
