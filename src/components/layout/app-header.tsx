"use client";
import { anchorMenu } from "@/components/motion/menu-origin";
import { RescueLinks } from "@/components/layout/rescue-links";
import { SearchHint } from "./search-hint";
import { SidebarToggle } from "@/components/layout/sidebar-toggle";
import { MobileNotificationSlot } from "./real-notification-toast";
import { RoleBadge } from "@/components/portal/role-badge";
import theme from "@/components/portal/portal-theme.module.css";
import { useMockAuth } from "@/features/auth/mock-auth";
import { cn } from "@/lib/utils";
import { useUiText } from "@/lib/i18n/use-ui-text";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Menu, Search, X } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { LanguageSwitch } from "@/components/ui/language-switch";
import { NotificationPopover } from "@/components/layout/notification-popover";
import { ProfilePopover } from "@/components/layout/profile-popover";
import { getNavigation, type DesktopNavItem } from "@/lib/navigation";
import { ROUTES } from "@/lib/routes";
import { useLanguage } from "@/lib/i18n/language-context";
import type { PortalRole } from "@/types/navigation";
import { LiveIcon } from "@/components/motion/live-icon";
import { usePathname } from "next/navigation";
import { useVolunteerStore } from "@/features/volunteer-dashboard/volunteer-store";
import {
  missionNavigation,
  currentMissionHref,
  selectedNavigationHref,
} from "@/components/navigation/navigation-state";
import { NavigationFeedback } from "@/components/navigation/navigation-feedback";

export function AppHeader({
  role,
  activeHref,
  profileName,
  profileDescription,
  avatarInitials,
  notificationHref,
}: {
  role: PortalRole;
  activeHref?: string;
  eyebrow?: string;
  description?: string;
  profileName?: string;
  profileDescription?: string;
  avatarInitials?: string;
  notificationHref?: string;
  unreadNotifications?: number;
}) {
  const tx = useUiText();
  const pathname = usePathname();
  const dashboard = pathname === ROUTES[role].dashboard;
  const { dutyMissionId } = useVolunteerStore();
  const { session } = useMockAuth();
  const { language } = useLanguage();
  const isBn = language === "bn";
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerClosing, setDrawerClosing] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const drawerId = useId();
  const items = missionNavigation(
    getNavigation(role) as DesktopNavItem[],
    role === "volunteer" ? currentMissionHref(dutyMissionId) : undefined,
  );
  const selected = selectedNavigationHref(
    items,
    activeHref || pathname,
    pathname,
  );
  const closeDrawerImmediate = useCallback(() => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    setDrawerClosing(false);
    setDrawerOpen(false);
  }, []);
  const requestCloseDrawer = useCallback(() => {
    if (!drawerOpen || drawerClosing) return;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      closeDrawerImmediate();
      return;
    }
    setDrawerClosing(true);
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      setDrawerClosing(false);
      setDrawerOpen(false);
    }, 185);
  }, [closeDrawerImmediate, drawerClosing, drawerOpen]);
  const [renderedPath, setRenderedPath] = useState(pathname);
  if (renderedPath !== pathname) {
    setRenderedPath(pathname);
    setDrawerClosing(false);
    setDrawerOpen(false);
    setSearchOpen(false);
    setQuery("");
  }
  const filtered = items.filter((item) =>
    [tx(item.label), item.label].some((label) =>
      label.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "k") {
        event.preventDefault();
        setSearchOpen(true);
        input.current?.focus();
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        requestCloseDrawer();
      }
    };
    const outside = (event: MouseEvent) => {
      if (!container.current?.contains(event.target as Node))
        setSearchOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", outside);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", outside);
    };
  }, [requestCloseDrawer]);
  useEffect(() => {
    return () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    };
  }, []);
  useEffect(() => {
    if (!drawerOpen) return;
    const previous = document.documentElement.style.overflow;
    const dialog = drawer.current;
    const opener = menuButton.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      anchorMenu(opener, dialog.querySelector("aside"));
      dialog.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
    }
    document.documentElement.style.overflow = "hidden";
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onResize = () => {
      if (desktop.matches) closeDrawerImmediate();
    };
    desktop.addEventListener("change", onResize);
    return () => {
      desktop.removeEventListener("change", onResize);
      dialog?.close();
      document.documentElement.style.overflow = previous;
      opener?.focus({ preventScroll: true });
    };
  }, [drawerOpen, closeDrawerImmediate]);
  function handleDrawerKeys(event: ReactKeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;
    const controls = [
      ...event.currentTarget.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]):not([tabindex="-1"])',
      ),
    ].filter((node) => node.getClientRects().length);
    const first = controls[0],
      last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }
  return (
    <header
      className={`${theme.header} sticky top-0 z-50`}
    >
      <div className="mx-auto flex h-16 min-w-0 max-w-7xl items-center justify-between gap-1 px-2 min-[375px]:gap-2 min-[375px]:px-3 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-1.5 min-[375px]:gap-2 sm:gap-3">
          <button
            ref={menuButton}
            type="button"
            aria-label={tx("Open mobile navigation menu")}
            aria-expanded={drawerOpen && !drawerClosing}
            aria-controls={drawerId}
            aria-haspopup="dialog"
            onClick={() => {
              if (closeTimer.current !== null) {
                window.clearTimeout(closeTimer.current);
                closeTimer.current = null;
              }
              setDrawerClosing(false);
              setDrawerOpen(true);
            }}
            className="liquid-glass-pill grid h-11 w-10 shrink-0 place-items-center rounded-xl transition-transform duration-150 active:scale-90 min-[375px]:w-11 lg:hidden"
          >
            <Menu
              className={cn(
                "size-5 transition-transform duration-200",
                drawerOpen && !drawerClosing && "rotate-90 scale-90",
              )}
            />
          </button>
          <div className={cn("lg:hidden", !dashboard && "max-[374px]:hidden")}>
            <BrandLogo compact />
          </div>
          <SidebarToggle />
          {!dashboard && <RoleBadge role={role} />}
          <div ref={container} className="relative hidden min-w-0 sm:block">
            <label className="relative block">
              <span className="sr-only">{tx("Find a page")}</span>
              <Search className="pointer-events-none absolute left-3 top-3.5 z-10 size-4 text-slate-400" />
              <input
                ref={input}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setSearchOpen(true);
                }}
                onFocus={() => {
                  setSearchFocused(true);
                  setSearchOpen(true);
                }}
                onBlur={() => setSearchFocused(false)}
                placeholder={searchFocused ? (isBn ? "খুঁজুন" : "Search") : undefined}
                title={tx("Find a page (Ctrl+K)")}
                className="liquid-glass-control h-11 w-32 rounded-xl border border-white/80 ring-1 ring-slate-200/70 pl-9 pr-3 text-xs md:w-44 lg:w-44 xl:w-64 outline-none focus:border-brand-500"
              />
              {!searchFocused && !query && (
                <SearchHint key={language} bn={isBn} />
              )}
            </label>
            {searchOpen && (
              <nav
                aria-label={tx("Page search results")}
                className="absolute left-0 top-12 z-50 grid max-h-80 w-72 gap-1 overflow-y-auto rounded-2xl border border-slate-200/90 bg-white p-2 shadow-2xl"
              >
                <p className="px-3 py-2 text-xs text-muted-600">
                  {isBn
                    ? tx("আপনার account-এর পেজ")
                    : tx("Pages for your account")}
                </p>
                {query.trim().length >= 2 && <RescueLinks key={session?.id + query} query={query.trim()} close={() => { setSearchOpen(false); setQuery(""); }} />}
                {filtered.length ? (
                  filtered.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => {
                        setSearchOpen(false);
                        setQuery("");
                      }}
                      className="flex items-center gap-2 rounded-xl p-3 text-sm hover:bg-[var(--role-soft)]"
                    >
                      <LiveIcon
                        icon={item.icon}
                        className="size-4 text-[var(--role-ink)]"
                      />
                      {tx(item.label)}
                    </Link>
                  ))
                ) : (
                  <p className="p-3 text-sm">{tx("No pages found.")}</p>
                )}
              </nav>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1 min-[375px]:gap-1.5 sm:gap-2">
          <LanguageSwitch touchFriendly />
          {notificationHref && (
            <NotificationPopover
              role={role}
              notificationHref={notificationHref}
            />
          )}
          <ProfilePopover
            role={role}
            profileName={profileName}
            profileDescription={profileDescription}
            avatarInitials={avatarInitials}
          />
        </div>
      </div>
      <MobileNotificationSlot />
      {drawerOpen &&
        createPortal(
          <dialog
            data-portal-role={role}
            data-closing={drawerClosing ? "true" : undefined}
            ref={drawer}
            id={drawerId}
            aria-label={tx("Account navigation")}
            onKeyDown={handleDrawerKeys}
            onCancel={(event) => {
              event.preventDefault();
              requestCloseDrawer();
            }}
            className={cn(
              theme.theme,
              drawerClosing && theme.mobileDrawerClosing,
              "fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0",
            )}
          >
            <button
              type="button"
              tabIndex={-1}
              aria-label={tx("Close mobile navigation")}
              className={cn(
                theme.mobileDrawerBackdrop,
                "absolute inset-0 bg-slate-950/35 backdrop-blur-sm",
              )}
              onClick={requestCloseDrawer}
            />
            <aside
              className={cn(
                theme.mobileDrawerPanel,
                "relative flex h-full w-[min(86%,22rem)] flex-col rounded-r-3xl border-r border-slate-200/90 bg-white p-4 shadow-2xl pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]",
              )}
            >
              <div className="mb-4 flex shrink-0 items-center justify-between border-b border-white/60 pb-3">
                <RoleBadge role={role} />
                <button
                  autoFocus
                  type="button"
                  aria-label={tx("Close navigation")}
                  onClick={requestCloseDrawer}
                  className="liquid-glass-pill grid size-10 place-items-center rounded-xl transition-transform duration-200 hover:rotate-90 active:scale-90"
                >
                  <X className="size-5" />
                </button>
              </div>
              <nav className="grid min-h-0 gap-1.5 overflow-y-auto overscroll-contain pr-0.5">
                {items.map((item, index) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={item.href === selected ? "page" : undefined}
                    onClick={closeDrawerImmediate}
                    style={{ "--nav-index": index } as CSSProperties}
                    className={cn(
                      theme.drawerLink,
                      theme.mobileDrawerItem,
                      "flex min-h-11 max-md:min-h-[55px] items-center gap-3 rounded-xl border border-transparent p-3 text-sm font-semibold hover:bg-white/65",
                    )}
                  >
                    <LiveIcon
                      icon={item.icon}
                      motion={selected === item.href ? "once" : "interaction"}
                      className="size-5 shrink-0"
                    />
                    <span className="min-w-0 leading-snug [overflow-wrap:anywhere]">{tx(item.label)}</span>
                    <NavigationFeedback />
                  </Link>
                ))}
              </nav>
              <div className="mt-auto flex shrink-0 items-center gap-2 border-t border-emerald-900/10 px-2 pt-3 text-sm font-semibold text-emerald-950">
                <span className="truncate">{session?.displayName || profileName || tx("My account")}</span>
              </div>
            </aside>
          </dialog>,
          document.body,
        )}
    </header>
  );
}
