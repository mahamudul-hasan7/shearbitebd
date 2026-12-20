import { ROUTES } from "@/lib/routes";

// Duty is synced on every rider page. The open detail card may be historical.
export function currentMissionHref(missionId: string | null | undefined) {
  // A click before the first sync resolves the assignment on the server.
  if (missionId === undefined) return ROUTES.volunteer.mission("current");
  return missionId
    ? ROUTES.volunteer.mission(missionId)
    : ROUTES.volunteer.dispatches + "#dispatch-duty";
}

export function selectedNavigationHref(
  items: readonly { href: string }[],
  activeHref: string,
  pathname: string,
) {
  const exact = items.find((item) => item.href === activeHref);
  if (exact) return exact.href;
  return items
    .filter(
      (item) =>
        !item.href.includes("#") &&
        (pathname === item.href || pathname.startsWith(item.href + "/")),
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

export function focusedPortalPath(pathname: string) {
  return (
    /\/(new|edit|confirm-delivery|distribution|report-issue)\/?$/.test(pathname) ||
    /^\/ngo\/discover\/map\/?$/.test(pathname)
  );
}

export function missionNavigation<T extends { href: string }>(
  items: T[],
  missionHref?: string,
): T[] {
  return missionHref
    ? items.map((item) =>
        item.href.endsWith("#active-mission")
          ? { ...item, href: missionHref }
          : item,
      )
    : items;
}
