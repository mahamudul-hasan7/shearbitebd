"use client";

import { ROUTES } from "@/lib/routes";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { useContext, useLayoutEffect, useRef, type ReactNode } from "react";
import { focusedPortalPath, PortalFrameContext } from "./portal-frame";
import { usePageEntrance } from "@/components/navigation/navigation-motion";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AppHeader } from "@/components/layout/app-header";
import { PageContainer } from "@/components/layout/page-container";
import { DesktopSidebar } from "@/components/navigation/desktop-sidebar";
import { MobileBottomNavigation } from "@/components/navigation/mobile-bottom-nav";
import { cn } from "@/lib/utils";
import type { PortalRole } from "@/types/navigation";
import { PortalTheme } from "@/components/portal/portal-theme";
import { DemoRoleSwitcher } from "@/components/portal/demo-role-switcher";
import theme from "@/components/portal/portal-theme.module.css";

export function PortalShell({
  role,
  activeHref,
  title,
  description,
  actions,
  actionsClassName,
  headerClassName,
  backHref,
  backClassName,
  backLabel = "ফিরে যান",
  hideMobileNav = false,
  profileName,
  profileDescription,
  avatarInitials,
  notificationHref,
  unreadNotifications,
  compactHeader = true,
  titleClassName,
  children,
}: {
  role: PortalRole;
  activeHref: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  actionsClassName?: string;
  headerClassName?: string;
  backHref?: string;
  backClassName?: string;
  backLabel?: string;
  hideMobileNav?: boolean;
  profileName?: string;
  profileDescription?: string;
  avatarInitials?: string;
  notificationHref?: string;
  unreadNotifications?: number;
  compactHeader?: boolean;
  titleClassName?: string;
  children: ReactNode;
}) {
  const tx = useUiText();
  const pathname = usePathname();
  const frame = useContext(PortalFrameContext);
  const main = useRef<HTMLElement>(null);
  const previewPath = useRef<string | null>(null);
  usePageEntrance(main, pathname, frame?.previousPath || previewPath);
  useLayoutEffect(() => {
    frame?.updatePage({
      pathname,
      activeHref,
      hideMobileNav,
      profileName,
      profileDescription,
      avatarInitials,
      notificationHref,
    });
  }, [
    frame,
    pathname,
    activeHref,
    hideMobileNav,
    profileName,
    profileDescription,
    avatarInitials,
    notificationHref,
  ]);
  const shouldHideMobileNav =
    hideMobileNav || focusedPortalPath(pathname);

  const content = (
    <PageContainer
      className={cn(
        "flex-1 pt-4 sm:pt-8",
        pathname.startsWith("/volunteer/") && theme.riderContainer,
        shouldHideMobileNav
          ? "pb-8 sm:pb-12"
          : "pb-[calc(9.5rem+env(safe-area-inset-bottom))] lg:pb-24",
      )}
    >
      <main ref={main} data-portal-page={pathname} className="relative z-[1] min-w-0">
        {backHref && (
          <nav aria-label="Breadcrumb" className="mb-2 hidden min-w-0 items-center gap-2 text-xs text-emerald-900 lg:flex">
            <Link className="hover:underline" href={ROUTES[role].dashboard}>{tx("Dashboard")}</Link>
            {backHref !== ROUTES[role].dashboard && <><span>/</span><Link className="shrink-0 hover:underline" href={backHref}>{backLabel}</Link></>}
            <span>/</span><span aria-current="page" className="truncate">{title}</span>
          </nav>
        )}
        {backHref && (
          <div className={cn("mb-4", backClassName, "lg:hidden")}>
            <Link
              href={backHref}
              aria-label={backLabel}
              className={`${theme.backLink} liquid-glass-pill inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all`}
            >
              <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-1" />
              <span>{backLabel}</span>
            </Link>
          </div>
        )}

        <div
          className={cn(
            compactHeader
              ? "mb-4 flex flex-col gap-2.5 sm:mb-8 sm:gap-4"
              : "mb-8 flex flex-col gap-4",
            "sm:flex-row sm:items-center sm:justify-between",
            headerClassName,
          )}
        >
          <div className="min-w-0 flex-1">
            <div
              className={cn(
                "items-center gap-2",
                compactHeader ? "hidden sm:flex" : "flex",
              )}
            >
              <span className={theme.workspaceLabel}>
                <span className="size-1.5 rounded-full bg-current" />
                {role === "donor"
                  ? tx("দাতা ওয়ার্কস্পেস · বাংলাদেশ")
                  : role === "volunteer"
                    ? tx("ভলান্টিয়ার স্কোয়াড · বাংলাদেশ")
                    : tx("এনজিও ওয়ার্কস্পেস · বাংলাদেশ")}
              </span>
            </div>
            <h1
              className={cn(
                compactHeader
                  ? "mt-0 text-xl font-black tracking-tight text-ink-900 sm:mt-2 sm:text-3xl lg:text-4xl"
                  : "mt-2 text-2xl font-black tracking-tight text-ink-900 sm:text-3xl lg:text-4xl",
                titleClassName,
              )}
            >
              {title}
            </h1>
            {description && (
              <p
                className={cn(
                  "mt-1.5 max-w-3xl text-sm leading-relaxed text-muted-600",
                  compactHeader && "hidden sm:block",
                )}
              >
                {description}
              </p>
            )}
          </div>
          {actions && (
            <div
              className={cn(
                "min-w-0 max-w-full shrink-0 self-start sm:self-center",
                actionsClassName,
              )}
            >
              {actions}
            </div>
          )}
        </div>
        {children}
      </main>
    </PageContainer>
  );
  if (frame?.role === role) return content;

  return (
    <PortalTheme role={role}>
      <div
        data-portal-shell={role}
        className={`${theme.ambientShell} relative min-h-screen antialiased text-ink-900 selection:bg-brand-100 selection:text-brand-900`}
      >
        <div className={theme.donorGlassCanvas} aria-hidden="true">
          <span className={`${theme.donorOrb} ${theme.donorOrbEmerald}`} />
          <span className={`${theme.donorOrb} ${theme.donorOrbTeal}`} />
          <span className={`${theme.donorOrb} ${theme.donorOrbSky}`} />
          <span className={`${theme.donorOrb} ${theme.donorOrbGold}`} />
        </div>
        <DesktopSidebar
          role={role}
          activeHref={activeHref}
          profileName={profileName}
          profileDescription={profileDescription}
          avatarInitials={avatarInitials}
        />
        <div className="min-w-0 flex flex-col min-h-screen lg:pl-[var(--sidebar-width)]">
          <AppHeader
            role={role}
            activeHref={activeHref}
            profileName={profileName}
            profileDescription={profileDescription}
            avatarInitials={avatarInitials}
            notificationHref={notificationHref}
            unreadNotifications={unreadNotifications}
          />
          {content}
          {/* Native Mobile Bottom Navigation App Bar (kept mounted, slides away in Focus Mode) */}
          <MobileBottomNavigation
            role={role}
            activeHref={activeHref}
            unreadNotifications={unreadNotifications}
            hidden={shouldHideMobileNav}
          />
        </div>
        <DemoRoleSwitcher hideOnMobile={shouldHideMobileNav} />
      </div>
    </PortalTheme>
  );
}
