"use client";
import { SidebarToggle } from "@/components/layout/sidebar-toggle";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowUpRight, Bell, Search, Menu, X, Leaf, LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import { adminNavigation } from "@/lib/navigation";
import { LanguageSwitch } from "@/components/ui/language-switch";
import { DemoRoleSwitcher } from "@/components/portal/demo-role-switcher";
import { useMockAuth } from "@/features/auth/mock-auth";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { useLanguage } from "@/lib/i18n/language-context";
import { useAdminQuery } from "./admin-shared";
import { useEffect, useRef, useState, type ReactNode } from "react";
import s from "./admin.module.css";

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
  const menu = useRef<HTMLDialogElement>(null);
  const [term, search] = useState("");
  const { data } = useAdminQuery<{ accounts: number; reports: number; support: number }>(
    "/api/admin/navigation",
  );
  const counts: Record<string, number | undefined> = {
    Verification: data?.accounts,
    Reports: data?.reports,
    "Support inbox": data?.support,
  };
  const openMenu = () => {
    search("");
    menu.current?.showModal();
  };
  useEffect(() => {
    const jump = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k" &&
        !document.querySelector('dialog[open],[role="dialog"]')
      ) {
        event.preventDefault();
        openMenu();
      }
    };
    window.addEventListener("keydown", jump);
    return () => window.removeEventListener("keydown", jump);
  }, []);
  const sidebar = useRef<HTMLElement>(null);
  useEffect(() => {
    const menu = sidebar.current;
    if (!menu) return;
    const observer = new ResizeObserver(() => {
      const selected = menu.querySelector<HTMLElement>('[aria-current="page"]');
      if (selected && menu.clientHeight && menu.scrollHeight > menu.clientHeight)
        selected.scrollIntoView({ block: "nearest" });
    });
    observer.observe(menu);
    return () => observer.disconnect();
  }, [active]);
  const current = adminNavigation.find((item) => active === item.href) || adminNavigation[0];
  const matches = adminNavigation.filter(({ label }) =>
    (label + " " + tx(label)).toLowerCase().includes(term.trim().toLowerCase()),
  );
  const nav = (mobile = false) => (
    <nav
      aria-label={tx(mobile ? "Mobile admin navigation" : "Admin navigation")}
      className={mobile ? s.mobileNav : s.nav}
    >
      {(mobile ? adminNavigation.slice(0, 4) : adminNavigation).map(({ label, href, icon: Icon }) => (
        <Link key={href} href={href} aria-current={active === href ? "page" : undefined}>
          <Icon size={20} />
          <span>
            {mobile && label === "Rescues" ? (language === "bn" ? "উদ্ধার" : tx(label)) : tx(label)}
          </span>
          {!mobile &&
            (counts[label] ? (
              <b className={s.navCount}>{counts[label]?.toLocaleString(language)}</b>
            ) : (
              <ArrowUpRight className={s.navArrow} size={16} />
            ))}
        </Link>
      ))}
      {mobile && (
        <button
          type="button"
          aria-haspopup="dialog"
          aria-current={adminNavigation.slice(4).includes(current) ? "page" : undefined}
          onClick={openMenu}
        >
          <Menu size={20} />
          {tx("More")}
        </button>
      )}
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
        <p className={s.navLabel}>{tx("MANAGE")}</p>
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
          <button type="button" className={s.jump} onClick={openMenu}>
            <Search size={17} /> {tx("Find an admin page")} <kbd>Ctrl K</kbd>
          </button>
          <Link className={s.mobileBrand} href="/admin/dashboard">
            <Leaf size={22} />
            ShareBite <small>{tx("Admin")}</small>
          </Link>
          <div className={s.headerActions}>
            <LanguageSwitch touchFriendly />
            <button
              type="button"
              className={s.inbox}
              aria-label={tx("Review queues")}
              onClick={openMenu}
            >
              <Bell size={18} />
              {!!(data?.accounts || data?.reports || data?.support) && <i />}
            </button>
            <DemoRoleSwitcher inHeader />
            <span className={s.headerIdentity}>{session?.displayName || tx("Administrator")}</span>
          </div>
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
            <button
              className={s.refresh}
              aria-label={tx("Refresh workspace")}
              onClick={() => window.dispatchEvent(new Event("sharebite:admin-refresh"))}
            >
              <RefreshCw size={17} />
              <span>{tx("Refresh")}</span>
            </button>
          </div>
          {children}
        </main>
      </div>
      {nav(true)}
      <dialog
        ref={menu}
        className={s.jumpMenu}
        aria-label={tx("Find an admin page")}
        onClick={(event) => {
          if (event.target === event.currentTarget) menu.current?.close();
        }}
      >
        <div>
          <div className="flex items-center gap-2">
            <Search size={19} />
            <input
              type="search"
              value={term}
              onChange={(e) => search(e.target.value)}
              placeholder={tx("Find an admin page")}
              aria-label={tx("Find an admin page")}
            />
            <button type="button" onClick={() => menu.current?.close()} aria-label={tx("Close")}>
              <X size={20} />
            </button>
          </div>
          {!matches.length && <p className="p-3 text-sm">{tx("No records match these filters.")}</p>}
          {matches.map(({ label, href, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={active === href ? "page" : undefined}
              onClick={() => menu.current?.close()}
            >
              <Icon size={18} />
              {tx(label)}
              {!!counts[label] && (
                <b className={s.navCount}>{counts[label]?.toLocaleString(language)}</b>
              )}
            </Link>
          ))}
          <button
            type="button"
            onClick={() => {
              menu.current?.close();
              void signOut();
            }}
          >
            <LogOut size={18} />
            {tx("Log out")}
          </button>
        </div>
      </dialog>
    </div>
  );
}
