"use client";
import { SidebarToggle } from "@/components/layout/sidebar-toggle";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  CircleAlert,
  HeartHandshake,
  History,
  Leaf,
  LogOut,
  Menu,
  MessagesSquare,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { adminNavigation } from "@/lib/navigation";
import { LanguageSwitch } from "@/components/ui/language-switch";
import { DemoRoleSwitcher } from "@/components/portal/demo-role-switcher";
import { useMockAuth } from "@/features/auth/mock-auth";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { useLanguage } from "@/lib/i18n/language-context";
import type { AdminSearchHit, AdminSearchResults } from "@/app/api/admin/search/route";
import { AdminNotificationPopover, type AdminQueueCounts } from "./admin-notification-popover";
import { labels, useAdminQuery } from "./admin-shared";
import { useEffect, useRef, useState, type ReactNode } from "react";
import s from "./admin.module.css";

const SEARCH_HISTORY_KEY = "sharebite_admin_search_history";
const MAX_SEARCH_HISTORY = 5;

type SearchHistoryItem = {
  query: string;
  subtitle?: string;
  href?: string;
};

function readSearchHistory(): SearchHistoryItem[] {
  try {
    const raw = window.localStorage.getItem(SEARCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is SearchHistoryItem =>
          Boolean(entry) && typeof entry.query === "string" && entry.query.trim().length > 0,
      )
      .slice(0, MAX_SEARCH_HISTORY);
  } catch {
    return [];
  }
}

function writeSearchHistory(items: SearchHistoryItem[]) {
  try {
    window.localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota or restricted storage errors.
  }
}

export function AdminShell({ children, date }: { children: ReactNode; date: string }) {
  const tx = useUiText();
  const { language } = useLanguage();
  const { session, signOut } = useMockAuth();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = params.get("tab");
  const active =
    pathname === "/admin/reports" && (tab === "support" || tab === "analytics")
      ? pathname + "?tab=" + tab
      : pathname;
  const moreMenu = useRef<HTMLDialogElement>(null);
  const searchBox = useRef<HTMLDivElement>(null);
  const mobileBox = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const mobileSearchInput = useRef<HTMLInputElement>(null);
  const [term, setTerm] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [remote, setRemote] = useState<AdminSearchResults | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [history, setHistory] = useState<SearchHistoryItem[]>([]);
  const [renderedPath, setRenderedPath] = useState(`${pathname}?${tab || ""}`);
  const currentKey = `${pathname}?${tab || ""}`;
  if (renderedPath !== currentKey) {
    setRenderedPath(currentKey);
    setSearchOpen(false);
    setMobileSearchOpen(false);
    setTerm("");
    setRemote(null);
  }
  useEffect(() => {
    const timer = window.setTimeout(() => setHistory(readSearchHistory()), 0);
    return () => window.clearTimeout(timer);
  }, []);
  const recordHistory = (entry: SearchHistoryItem) => {
    const query = entry.query.trim().slice(0, 120);
    if (!query) return;
    setHistory((prev) => {
      const next = [
        {
          query,
          ...(entry.subtitle ? { subtitle: entry.subtitle } : {}),
          ...(entry.href ? { href: entry.href } : {}),
        },
        ...prev.filter((item) => item.query.toLowerCase() !== query.toLowerCase()),
      ].slice(0, MAX_SEARCH_HISTORY);
      writeSearchHistory(next);
      return next;
    });
  };
  const removeHistory = (query: string) => {
    setHistory((prev) => {
      const next = prev.filter((item) => item.query.toLowerCase() !== query.toLowerCase());
      writeSearchHistory(next);
      return next;
    });
  };
  const clearHistory = () => {
    setHistory([]);
    writeSearchHistory([]);
  };
  const { data, refresh } = useAdminQuery<AdminQueueCounts>("/api/admin/navigation");
  const counts: Record<string, number | undefined> = {
    Verification: data?.accounts,
    Reports: data?.reports,
    "Support inbox": data?.support,
  };
  const closeSearch = () => {
    setSearchOpen(false);
    setMobileSearchOpen(false);
  };
  const openMoreMenu = () => {
    moreMenu.current?.showModal();
  };
  useEffect(() => {
    const jump = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k" &&
        !document.querySelector('dialog[open],[role="dialog"]')
      ) {
        event.preventDefault();
        if (window.matchMedia("(max-width: 1023px)").matches) {
          setMobileSearchOpen(true);
          setSearchOpen(true);
          requestAnimationFrame(() => mobileSearchInput.current?.focus());
        } else {
          setSearchOpen(true);
          searchInput.current?.focus();
          searchInput.current?.select();
        }
      }
      if (event.key === "Escape" && (searchOpen || mobileSearchOpen)) {
        setSearchOpen(false);
        setMobileSearchOpen(false);
        searchInput.current?.blur();
      }
    };
    const outside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!searchBox.current?.contains(target) && !mobileBox.current?.contains(target)) {
        setSearchOpen(false);
        setMobileSearchOpen(false);
      }
    };
    window.addEventListener("keydown", jump);
    document.addEventListener("mousedown", outside);
    return () => {
      window.removeEventListener("keydown", jump);
      document.removeEventListener("mousedown", outside);
    };
  }, [searchOpen, mobileSearchOpen]);
  useEffect(() => {
    const q = term.trim();
    if ((!searchOpen && !mobileSearchOpen) || q.length < 2) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError(false);
      try {
        const res = await fetch(`/api/admin/search?q=${encodeURIComponent(q)}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) throw new Error();
        const payload = (await res.json()) as AdminSearchResults;
        if (!controller.signal.aborted) {
          setRemote(payload);
          setSearching(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setRemote(null);
          setSearching(false);
          setSearchError(true);
        }
      }
    }, 220);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [term, searchOpen, mobileSearchOpen]);
  const sidebar = useRef<HTMLElement>(null);
  useEffect(() => {
    const navEl = sidebar.current;
    if (!navEl) return;
    const observer = new ResizeObserver(() => {
      const selected = navEl.querySelector<HTMLElement>('[aria-current="page"]');
      if (selected && navEl.clientHeight && navEl.scrollHeight > navEl.clientHeight)
        selected.scrollIntoView({ block: "nearest" });
    });
    observer.observe(navEl);
    return () => observer.disconnect();
  }, [active]);
  const current = adminNavigation.find((item) => active === item.href) || adminNavigation[0];
  const trimmed = term.trim();
  const hasRemoteQuery = trimmed.length >= 2;
  const activeRemote = hasRemoteQuery ? remote : null;
  const remoteSections: { key: string; label: string; icon: typeof Users; hits: AdminSearchHit[] }[] = activeRemote
    ? [
        { key: "users", label: "All Users", icon: Users, hits: activeRemote.users },
        { key: "rescues", label: "Rescues", icon: HeartHandshake, hits: activeRemote.rescues },
        { key: "reports", label: "Reports", icon: CircleAlert, hits: activeRemote.reports },
        { key: "support", label: "Support inbox", icon: MessagesSquare, hits: activeRemote.support },
      ].filter((section) => section.hits.length > 0)
    : [];
  const totalRemote = remoteSections.reduce((sum, sec) => sum + sec.hits.length, 0);

  const renderSearchResults = () => (
    <div className={s.searchDropdown} role="region" aria-label={tx("Page search results")}>
      <div className={s.jumpResults}>
        {!hasRemoteQuery ? (
          <div className={s.jumpSection}>
            <div className={s.historyHeader}>
              <p className={s.jumpSectionTitle}>{tx("Recent searches")}</p>
              {history.length > 0 && (
                <button type="button" className={s.historyClear} onClick={clearHistory}>
                  {tx("Clear history")}
                </button>
              )}
            </div>
            {history.length === 0 ? (
              <p className={s.jumpStatus}>{tx("No recent searches yet.")}</p>
            ) : (
              history.map((item) => (
                <div key={item.query} className={s.historyRow}>
                  {item.href ? (
                    <Link
                      href={item.href}
                      className={s.historyAction}
                      onClick={() => {
                        recordHistory(item);
                        closeSearch();
                      }}
                    >
                      <History size={16} aria-hidden="true" />
                      <span className={s.jumpHitBody}>
                        <strong>{item.query}</strong>
                        {item.subtitle && <small>{tx(labels[item.subtitle] || item.subtitle)}</small>}
                      </span>
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className={s.historyAction}
                      onClick={() => {
                        setTerm(item.query);
                        recordHistory(item);
                        if (mobileSearchOpen) mobileSearchInput.current?.focus();
                        else searchInput.current?.focus();
                      }}
                    >
                      <History size={16} aria-hidden="true" />
                      <span className={s.jumpHitBody}>
                        <strong>{item.query}</strong>
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    className={s.historyRemove}
                    aria-label={tx("Remove")}
                    title={tx("Remove")}
                    onClick={() => removeHistory(item.query)}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              ))
            )}
          </div>
        ) : (
          <>
            {searching && (
              <p role="status" className={s.jumpStatus}>
                {tx("Loading workspace…")}
              </p>
            )}
            {searchError && (
              <p role="alert" className={s.jumpStatus}>
                {tx("Could not load the admin workspace.")}
              </p>
            )}
            {remoteSections.map(({ key, label, icon: Icon, hits }) => (
              <div key={key} className={s.jumpSection}>
                <p className={s.jumpSectionTitle}>{tx(label)}</p>
                {hits.map((hit) => (
                  <Link
                    key={`${key}-${hit.id}`}
                    href={hit.href}
                    className={s.jumpHit}
                    onClick={() => {
                      recordHistory({ query: hit.title, subtitle: hit.subtitle, href: hit.href });
                      closeSearch();
                    }}
                  >
                    <Icon size={17} />
                    <span className={s.jumpHitBody}>
                      <strong>{hit.title}</strong>
                      <small>{tx(labels[hit.subtitle] || hit.subtitle)}</small>
                    </span>
                    <span className={s.jumpHitMeta}>{tx(labels[hit.meta] || hit.meta)}</span>
                  </Link>
                ))}
              </div>
            ))}
            {!searching && !searchError && totalRemote === 0 && (
              <p className={s.jumpStatus}>{tx("No records match these filters.")}</p>
            )}
          </>
        )}
      </div>
    </div>
  );

  const renderNavLink = (
    { label, href, icon: Icon }: (typeof adminNavigation)[number],
    mobile = false,
  ) => (
    <Link key={href} href={href} aria-current={active === href ? "page" : undefined}>
      <Icon size={20} />
      <span>
        {mobile && label === "Rescues"
          ? language === "bn"
            ? "উদ্ধার"
            : tx(label)
          : mobile && label === "Verification"
            ? language === "bn"
              ? "যাচাই"
              : "Verify"
            : mobile && label === "All Users"
              ? language === "bn"
                ? "ব্যবহারকারী"
                : "Users"
              : tx(label)}
      </span>
      {!mobile &&
        (counts[label] ? (
          <b className={s.navCount}>{counts[label]?.toLocaleString(language)}</b>
        ) : (
          <ArrowUpRight className={s.navArrow} size={16} />
        ))}
    </Link>
  );

  const nav = (mobile = false) =>
    mobile ? (
      <nav aria-label={tx("Mobile admin navigation")} className={s.mobileNav}>
        {adminNavigation.slice(0, 4).map((item) => renderNavLink(item, true))}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-current={adminNavigation.slice(4).includes(current) ? "page" : undefined}
          onClick={openMoreMenu}
        >
          <Menu size={20} />
          {tx("More")}
        </button>
      </nav>
    ) : (
      <nav aria-label={tx("Admin navigation")} className={s.nav}>
        <p className={s.navLabel}>{tx("OPERATIONS")}</p>
        {adminNavigation.slice(0, 4).map((item) => renderNavLink(item))}
        <p className={s.navLabelSpaced}>{tx("INSIGHTS & SUPPORT")}</p>
        {adminNavigation.slice(4).map((item) => renderNavLink(item))}
      </nav>
    );
  return (
    <div className={s.root}>
      <a href="#admin-content" className={s.skip}>
        {tx("Skip to content")}
      </a>
      <aside ref={sidebar} className={s.sidebar}>
        <Link href="/admin/dashboard" className={s.brand}>
          <span className={s.brandIcon}>
            <Leaf size={25} />
          </span>
          <span>
            ShareBite<span className={s.brandTag}>BD</span>
            <small>{tx("Admin workspace")}</small>
          </span>
        </Link>
        {nav()}
        <div className={s.sidebarFoot}>
          <div className={s.accessNote}>
            <ShieldCheck size={21} />
            <span>{tx("Administrator access")}</span>
          </div>
          <div className={s.identity}>
            <span className={s.avatar}>{session?.displayName?.slice(0, 1) || "A"}</span>
            <span>
              <strong>{session?.displayName || tx("Administrator")}</strong>
              <small>{tx("Administrator")}</small>
            </span>
            <button aria-label={tx("Log out")} onClick={() => void signOut()}>
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>
      <div className={s.workspace}>
        <header className={s.header}>
          <SidebarToggle />
          <span className={s.headerLabel}>
            <ShieldCheck size={17} />
            {tx("Operations workspace")}
          </span>
          <div ref={searchBox} className={s.headerSearchWrap}>
            <label className={s.headerSearch}>
              <Search size={17} aria-hidden="true" />
              <input
                ref={searchInput}
                type="search"
                value={term}
                onChange={(e) => {
                  setTerm(e.target.value);
                  setSearchOpen(true);
                  if (e.target.value.trim().length < 2) {
                    setRemote(null);
                    setSearching(false);
                    setSearchError(false);
                  }
                }}
                onFocus={() => setSearchOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && trimmed.length >= 2) {
                    recordHistory({ query: trimmed });
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setSearchOpen(false);
                    e.currentTarget.blur();
                  }
                }}
                placeholder={tx(searchOpen ? "Name, organization, email, phone or ID" : "Search users, rescues or reports")}
                aria-label={tx("Search users, rescues or reports")}
              />
              {term ? (
                <button
                  type="button"
                  className={s.searchClear}
                  aria-label={tx("Close")}
                  onClick={() => {
                    setTerm("");
                    setRemote(null);
                    setSearching(false);
                    setSearchError(false);
                    searchInput.current?.focus();
                  }}
                >
                  <X size={15} />
                </button>
              ) : (
                <kbd>Ctrl K</kbd>
              )}
            </label>
            {searchOpen && renderSearchResults()}
          </div>
          <Link className={s.mobileBrand} href="/admin/dashboard">
            <Leaf size={22} />
            ShareBite <small>{tx("Admin")}</small>
          </Link>
          <div className={s.headerActions}>
            <LanguageSwitch touchFriendly />
            <button
              type="button"
              className={s.mobileSearch}
              aria-label={tx("Search")}
              aria-expanded={mobileSearchOpen}
              onClick={() => {
                setMobileSearchOpen(true);
                setSearchOpen(true);
                requestAnimationFrame(() => mobileSearchInput.current?.focus());
              }}
            >
              <Search size={18} />
            </button>
            <AdminNotificationPopover
              counts={data}
              onRefresh={() => {
                refresh();
                window.dispatchEvent(new Event("sharebite:admin-refresh"));
              }}
            />
          </div>
          {mobileSearchOpen && (
            <div ref={mobileBox} className={s.mobileSearchOverlay}>
              <label className={s.headerSearch}>
                <Search size={17} aria-hidden="true" />
                <input
                  ref={mobileSearchInput}
                  type="search"
                  value={term}
                  onChange={(e) => {
                    setTerm(e.target.value);
                    if (e.target.value.trim().length < 2) {
                      setRemote(null);
                      setSearching(false);
                      setSearchError(false);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && trimmed.length >= 2) {
                      recordHistory({ query: trimmed });
                    }
                    if (e.key === "Escape") {
                      e.preventDefault();
                      setMobileSearchOpen(false);
                      setSearchOpen(false);
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder={tx("Name, organization, email, phone or ID")}
                  aria-label={tx("Search users, rescues or reports")}
                />
                <button
                  type="button"
                  className={s.searchClear}
                  aria-label={tx("Close")}
                  onClick={() => {
                    setMobileSearchOpen(false);
                    setSearchOpen(false);
                    setTerm("");
                    setRemote(null);
                  }}
                >
                  <X size={18} />
                </button>
              </label>
              {renderSearchResults()}
            </div>
          )}
        </header>
        <main id="admin-content" className={s.main}>
          <div className={s.pageHeading}>
            <div>
              <p className={s.eyebrow}>
                {new Intl.DateTimeFormat(language === "bn" ? "bn-BD" : "en-GB", {
                  dateStyle: "full",
                  timeZone: "Asia/Dhaka",
                }).format(new Date(date))}
              </p>
              <h1>{tx(current.label)}</h1>
            </div>
            <div className={s.headingActions}>
              {active === "/admin/dashboard" && (
                <span className={s.livePill}>
                  <i aria-hidden="true" />
                  {tx("Live")}
                </span>
              )}
              <button
                className={s.refresh}
                aria-label={tx("Refresh workspace")}
                onClick={() => window.dispatchEvent(new Event("sharebite:admin-refresh"))}
              >
                <RefreshCw size={17} />
                <span>{tx("Refresh")}</span>
              </button>
            </div>
          </div>
          {children}
        </main>
      </div>
      {nav(true)}
      <dialog
        ref={moreMenu}
        className={s.jumpMenu}
        aria-label={tx("Mobile admin navigation")}
        onClick={(event) => {
          if (event.target === event.currentTarget) moreMenu.current?.close();
        }}
      >
        <div>
          <div className={s.jumpSearchBar}>
            <strong className="flex-1 px-2 text-sm">{tx("More")}</strong>
            <button type="button" onClick={() => moreMenu.current?.close()} aria-label={tx("Close")}>
              <X size={20} />
            </button>
          </div>
          <div className={s.jumpResults}>
            <div className={s.jumpSection}>
              {adminNavigation.slice(4).map(({ label, href, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={active === href ? "page" : undefined}
                  onClick={() => moreMenu.current?.close()}
                >
                  <Icon size={18} />
                  <span>{tx(label)}</span>
                  {!!counts[label] && (
                    <b className={s.navCount}>{counts[label]?.toLocaleString(language)}</b>
                  )}
                </Link>
              ))}
            </div>
          </div>
          <button
            type="button"
            className={s.jumpLogout}
            onClick={() => {
              moreMenu.current?.close();
              void signOut();
            }}
          >
            <LogOut size={18} />
            {tx("Log out")}
          </button>
        </div>
      </dialog>
      <DemoRoleSwitcher />
    </div>
  );
}
