"use client";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import {
  Bell,
  Bike,
  ClipboardList,
  History,
  LayoutDashboard,
  Navigation,
  PackageSearch,
  Plus,
  Search,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ROUTES } from "@/lib/routes";
import { useVolunteerStore } from "@/features/volunteer-dashboard/volunteer-store";
import { useNotificationFeed } from "@/lib/notifications/use-notification-feed";
import type { PortalRole } from "@/types/navigation";
import { LiveIcon } from "@/components/motion/live-icon";
import styles from "./mobile-bottom-nav.module.css";
import { NAVIGATION_MOTION } from "./navigation-motion";
import { NavigationFeedback } from "./navigation-feedback";
import { currentMissionHref } from "./navigation-state";

// Visual tab positions only; no account information is retained here.
const lastSelection = new Map<PortalRole, number>();
const dashboardHrefs = new Set<string>([
  ROUTES.donor.dashboard,
  ROUTES.ngo.dashboard,
  ROUTES.volunteer.dashboard,
]);

interface MobileTabItem {
  label: string;
  href: string;
  icon: LucideIcon;
  isPrimary?: boolean;
  isNotification?: boolean;
}

// Short alternatives keep the five links readable beside Quick Switch.
const compactLabels: Record<string, { bn: string; en: string }> = {
  "হোম": { bn: "মূল পাতা", en: "Home" },
  "কমান্ড": { bn: "মূল পাতা", en: "Home" },
  "অনুদান": { bn: "অনুদান", en: "Posts" },
  "পোস্ট": { bn: "পোস্ট", en: "Post" },
  "অ্যালার্ট": { bn: "খবর", en: "Alerts" },
  "প্রোফাইল": { bn: "প্রোফাইল", en: "Profile" },
  "খাদ্য খুঁজুন": { bn: "খুঁজুন", en: "Find" },
  "চাহিদা": { bn: "চাহিদা", en: "Request" },
  "ক্লেইম": { bn: "ক্লেইম", en: "Claims" },
  "ডিসপ্যাচ": { bn: "ডিসপ্যাচ", en: "Jobs" },
  "মিশন": { bn: "মিশন", en: "Mission" },
  "হিস্ট্রি": { bn: "হিস্ট্রি", en: "History" },
  "আইডি কার্ড": { bn: "আইডি", en: "ID card" },
};

const NON_TEXT_INPUT_TYPES = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target.tagName === "TEXTAREA") return true;
  if (target.tagName === "INPUT") {
    const type = (target as HTMLInputElement).type.toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(type);
  }
  return false;
}

function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const viewport = window.visualViewport;
    let focusedEditable = false;

    const evaluate = () => {
      const mobile = window.innerWidth < 1024;
      const shrunk = viewport
        ? window.innerHeight - viewport.height > 140
        : false;
      const next = mobile && (shrunk || (focusedEditable && window.matchMedia("(pointer: coarse)").matches));
      setOpen(next);
      if (next) {
        document.documentElement.dataset.keyboardOpen = "true";
      } else {
        delete document.documentElement.dataset.keyboardOpen;
      }
    };

    const handleFocusIn = (event: FocusEvent) => {
      focusedEditable = isEditableTarget(event.target);
      evaluate();
    };
    const handleFocusOut = () => {
      focusedEditable = false;
      window.setTimeout(() => {
        focusedEditable = isEditableTarget(document.activeElement);
        evaluate();
      }, 60);
    };

    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("focusout", handleFocusOut);
    viewport?.addEventListener("resize", evaluate);
    window.addEventListener("resize", evaluate);

    return () => {
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("focusout", handleFocusOut);
      viewport?.removeEventListener("resize", evaluate);
      window.removeEventListener("resize", evaluate);
      delete document.documentElement.dataset.keyboardOpen;
    };
  }, []);

  return open;
}

function matchesTabRoute(
  role: PortalRole,
  tabHref: string,
  activeHref: string,
  pathname: string,
): boolean {
  const check = (prefix: string) =>
    activeHref === prefix ||
    activeHref.startsWith(prefix + "/") ||
    pathname === prefix ||
    pathname.startsWith(prefix + "/");

  if (tabHref === activeHref || pathname === tabHref) return true;
  if (dashboardHrefs.has(tabHref)) return false;

  if (tabHref.includes("#")) return false;
  if (activeHref.startsWith(tabHref + "/") || pathname.startsWith(tabHref + "/")) {
    return true;
  }

  if (role === "donor" && tabHref === ROUTES.donor.profile) {
    return (
      check(ROUTES.donor.settings) ||
      check(ROUTES.donor.addresses) ||
      check(ROUTES.donor.support) ||
      check(ROUTES.donor.ngos)
    );
  }
  if (role === "ngo" && tabHref === ROUTES.ngo.discover) {
    return check("/ngo/donations");
  }
  if (role === "ngo" && tabHref === ROUTES.ngo.claims) {
    return check(ROUTES.ngo.requests);
  }
  return false;
}

function getMobileTabs(role: PortalRole, missionHref: string): MobileTabItem[] {
  switch (role) {
    case "donor":
      return [
        { label: "হোম", href: ROUTES.donor.dashboard, icon: LayoutDashboard },
        { label: "অনুদান", href: ROUTES.donor.donations, icon: PackageSearch },
        {
          label: "পোস্ট",
          href: ROUTES.donor.newDonation,
          icon: Plus,
          isPrimary: true,
        },
        {
          label: "অ্যালার্ট",
          href: ROUTES.donor.notifications,
          icon: Bell,
          isNotification: true,
        },
        { label: "প্রোফাইল", href: ROUTES.donor.profile, icon: UserRound },
      ];
    case "ngo":
      return [
        { label: "হোম", href: ROUTES.ngo.dashboard, icon: LayoutDashboard },
        { label: "খাদ্য খুঁজুন", href: ROUTES.ngo.discover, icon: Search },
        {
          label: "চাহিদা",
          href: ROUTES.ngo.newRequest,
          icon: Plus,
          isPrimary: true,
        },
        { label: "ক্লেইম", href: ROUTES.ngo.claims, icon: ClipboardList },
        {
          label: "অ্যালার্ট",
          href: ROUTES.ngo.notifications,
          icon: Bell,
          isNotification: true,
        },
      ];
    case "volunteer":
    default:
      return [
        {
          label: "কমান্ড",
          href: ROUTES.volunteer.dashboard,
          icon: LayoutDashboard,
        },
        {
          label: "ডিসপ্যাচ",
          href: ROUTES.volunteer.dispatches,
          icon: Navigation,
        },
        {
          label: "মিশন",
          href: missionHref,
          icon: Bike,
          isPrimary: true,
        },
        { label: "হিস্ট্রি", href: ROUTES.volunteer.history, icon: History },
        {
          label: "আইডি কার্ড",
          href: ROUTES.volunteer.idCard,
          icon: ShieldCheck,
        },
      ];
  }
}

export function MobileBottomNavigation({
  role,
  activeHref,
  hidden = false,
}: {
  role: PortalRole;
  activeHref: string;
  unreadNotifications?: number;
  hidden?: boolean;
}) {
  const tx = useUiText();
  const { language } = useLanguage();
  const pathname = usePathname();
  const keyboardOpen = useKeyboardOpen();
  const isHidden = hidden || keyboardOpen;
  const { dutyMissionId } = useVolunteerStore();
  const feed = useNotificationFeed();
  const unreadNotifications = feed.notifications.filter(
    (item) => !item.read,
  ).length;
  const items = getMobileTabs(role, currentMissionHref(dutyMissionId));
  const isTabActive = (item: MobileTabItem) => {
    if (
      role === "volunteer" &&
      item.isPrimary &&
      pathname.startsWith("/volunteer/missions/")
    ) {
      return true;
    }
    return matchesTabRoute(role, item.href, activeHref, pathname);
  };
  const activeIndex = items.findIndex(
    (item) => !item.isPrimary && isTabActive(item),
  );
  const selection = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    if (activeIndex < 0 || isHidden) return;
    const previous = lastSelection.get(role);
    lastSelection.set(role, activeIndex);
    const element = selection.current;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (
      !element ||
      !element.getClientRects().length ||
      previous === undefined ||
      previous === activeIndex ||
      preference.matches ||
      document.hidden ||
      typeof element.animate !== "function"
    )
      return;
    const step = element.getBoundingClientRect().width + 2;
    const animation = element.animate(
      [
        { transform: `translateX(${previous * step}px)` },
        { transform: `translateX(${activeIndex * step}px)` },
      ],
      NAVIGATION_MOTION,
    );
    const stop = () => {
      if (preference.matches) animation.cancel();
    };
    preference.addEventListener("change", stop);
    return () => {
      animation.cancel();
      preference.removeEventListener("change", stop);
    };
  }, [role, activeIndex, isHidden]);

  function reflectTouch(event: PointerEvent<HTMLElement>) {
    const element = event.currentTarget;
    const box = element.getBoundingClientRect();
    element.style.setProperty("--glass-x", `${event.clientX - box.left}px`);
    element.style.setProperty("--glass-y", `${event.clientY - box.top}px`);
  }

  return (
    <nav
      className={styles.shell}
      style={{ "--active-tab": Math.max(activeIndex, 0) } as CSSProperties}
      onPointerDown={reflectTouch}
      onPointerMove={reflectTouch}
      aria-label={tx("Mobile Bottom App Navigation")}
      aria-hidden={isHidden || undefined}
      inert={isHidden || undefined}
      data-testid="mobile-bottom-nav"
      data-role={role}
      data-active-index={activeIndex}
      data-hidden={isHidden ? "true" : "false"}
    >
      <div className={styles.items}>
        <span
          ref={selection}
          className={styles.selection}
          aria-hidden="true"
          data-visible={activeIndex >= 0}
          data-testid="mobile-nav-selection"
        />
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = isTabActive(item);
          const label = compactLabels[item.label]?.[language] ?? tx(item.label);

          if (item.isPrimary) {
            return (
              <Link
                key={item.label}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={styles.primaryItem}
                data-testid={
                  role === "donor" ? "donor-mobile-post-action" : undefined
                }
                data-primary-action
              >
                <span className={styles.primaryAction}>
                  <LiveIcon icon={Icon} className={styles.primaryIcon} />
                  <NavigationFeedback />
                </span>
                <span className={styles.primaryLabel}>{label}</span>
              </Link>
            );
          }

          return (
            <Link
              key={item.label}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={styles.tab}
            >
              <div className={styles.iconWrap}>
                <LiveIcon
                  icon={Icon}
                  key={`${item.href}-${isActive}`}
                  motion={isActive ? "once" : "interaction"}
                  className={styles.icon}
                />

                {/* Live Unread Notification Dot/Badge */}
                {item.isNotification && unreadNotifications > 0 && (
                  <span className={styles.badge}>
                    {Math.min(9, unreadNotifications).toLocaleString(language === "bn" ? "bn-BD" : "en-BD")}{unreadNotifications > 9 ? "+" : ""}
                  </span>
                )}
              </div>
              <span className={styles.label}>{label}</span>
              <NavigationFeedback />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export const MobileBottomNav = MobileBottomNavigation;
