"use client";
import { useMenuOrigin } from "@/components/motion/menu-origin";
import mobile from "./home-mobile.module.css";
import layout from "./home-layout.module.css";
import responsive from "./home-responsive.module.css";
import { DesktopHero } from "./desktop-hero";
import { HowItWorksVideo } from "./how-it-works-video";
import { MobileHomeView } from "./mobile-home-view";
import { UiText } from "@/lib/i18n/ui-text-node";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { useLanguage } from "@/lib/i18n/language-context";
import { localizeUiCopy } from "@/lib/i18n/ui-text";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bike, Building2, KeyRound, Menu, Utensils, X } from "lucide-react";
import { LandingSections } from "./landing-sections";
import { BrandLogo } from "@/components/brand/brand-logo";
import { getRoleLandingRoute, useMockAuth } from "@/features/auth/mock-auth";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";

const copy = {
  bn: {
    nav: {
      home: "হোম",
      howItWorks: "কাজের ধাপ",
      safety: "খাদ্য নিরাপত্তা",
      impact: "কমিউনিটি ইমপ্যাক্ট",
      faq: "সাধারণ জিজ্ঞাসা",
      partners: "এনজিও ও পার্টনার্স",
      login: "লগইন করুন",
      join: "যুক্ত হোন",
      donorPortal: "ডোনার পোর্টাল",
      ngoPortal: "এনজিও পোর্টাল",
      volunteerPortal: "ভলান্টিয়ার কমান্ড",
      closeMenu: "মেনু বন্ধ করুন",
    },
  },
  en: {
    nav: {
      home: "Home",
      howItWorks: "Rescue steps",
      safety: "Food Safety",
      impact: "Community Impact",
      faq: "FAQ",
      partners: "NGOs & Partners",
      login: "Sign In",
      join: "Join ShareBite",
      donorPortal: "Donor Portal",
      ngoPortal: "NGO Portal",
      volunteerPortal: "Volunteer Command",
      closeMenu: "Close Menu",
    },
  },
};

export function HomeView() {
  const tx = useUiText();
  const { session } = useMockAuth();
  const primaryHref = session ? getRoleLandingRoute(session.role) : ROUTES.auth.roleSelection;
  const { language: lang, setLanguage: setLang } = useLanguage();
  const [activeNav, setActiveNav] = useState<string>("hero");
  const [videoTrigger, setVideoTrigger] = useState<HTMLButtonElement | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const menuPanel = useMenuOrigin(isMobileMenuOpen, menuTrigger);
  const [isScrolled, setIsScrolled] = useState(false);
  const navRef = useRef<HTMLElement | null>(null);
  const navLinkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const scrollLockUntilRef = useRef(0);
  const [navIndicator, setNavIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });



  const isBn = lang === "bn";
  const t = localizeUiCopy(copy[lang], lang);

  const measureNavIndicator = useCallback(() => {
    const navEl = navRef.current;
    const activeEl = navLinkRefs.current[activeNav];
    if (!navEl || !activeEl || activeEl.offsetWidth === 0) return;

    const nextLeft = activeEl.offsetLeft;
    const nextWidth = activeEl.offsetWidth;
    setNavIndicator((prev) =>
      prev.ready && prev.left === nextLeft && prev.width === nextWidth
        ? prev
        : { left: nextLeft, width: nextWidth, ready: true },
    );
  }, [activeNav]);

  useLayoutEffect(() => {
    measureNavIndicator();
  }, [measureNavIndicator, lang]);

  useEffect(() => {
    const navEl = navRef.current;
    if (!navEl) return;

    let cancelled = false;
    const handleResize = () => measureNavIndicator();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(handleResize) : null;
    observer?.observe(navEl);
    window.addEventListener("resize", handleResize);
    document.fonts?.ready.then(() => {
      if (!cancelled) measureNavIndicator();
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
      window.removeEventListener("resize", handleResize);
    };
  }, [measureNavIndicator]);

  useEffect(() => {
    const orderedIds = ["hero", "how-it-works", "standards", "impact", "faq"];
    let frameId = 0;

    const updateOnScroll = () => {
      frameId = 0;
      const scrollY = window.scrollY;
      // Hysteresis prevents rapid scroll threshold oscillation near top of page.
      setIsScrolled((prev) => (prev ? scrollY >= 12 : scrollY > 36));

      if (window.innerWidth < 1024) return;
      if (performance.now() < scrollLockUntilRef.current) return;

      if (scrollY < 140) {
        setActiveNav((prev) => (prev === "hero" ? prev : "hero"));
        return;
      }

      const nearBottom = scrollY + window.innerHeight >= document.documentElement.scrollHeight - 48;
      if (nearBottom) {
        setActiveNav((prev) => (prev === "faq" ? prev : "faq"));
        return;
      }

      const probeY = scrollY + 140;
      let resolved = "hero";
      for (let i = orderedIds.length - 1; i >= 0; i -= 1) {
        const el = document.getElementById(orderedIds[i]);
        if (el && probeY >= el.offsetTop) {
          resolved = orderedIds[i];
          break;
        }
      }
      setActiveNav((prev) => (prev === resolved ? prev : resolved));
    };

    const scheduleUpdate = () => {
      if (!frameId) {
        frameId = window.requestAnimationFrame(updateOnScroll);
      }
    };

    const releaseScrollLock = () => {
      scrollLockUntilRef.current = 0;
    };

    updateOnScroll();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    window.addEventListener("wheel", releaseScrollLock, { passive: true });
    window.addEventListener("touchstart", releaseScrollLock, { passive: true });
    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      window.removeEventListener("wheel", releaseScrollLock);
      window.removeEventListener("touchstart", releaseScrollLock);
    };
  }, []);

  const navLinks = [
    { id: "hero", label: t.nav.home, href: "#hero" },
    { id: "how-it-works", label: t.nav.howItWorks, href: "#how-it-works" },
    { id: "standards", label: t.nav.safety, href: "#standards" },
    { id: "impact", label: t.nav.impact, href: "#impact" },
    { id: "faq", label: t.nav.faq, href: "#faq" },
  ];

  const handleNavClick = (id: string, href: string, startedAt: number) => {
    scrollLockUntilRef.current = startedAt + 900;
    setActiveNav(id);
    setIsMobileMenuOpen(false);
    if (id === "hero") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const el = document.querySelector(href);
    if (el) {
      const headerOffset = 72;
      const targetTop = Math.max(0, el.getBoundingClientRect().top + window.scrollY - headerOffset);
      window.scrollTo({
        top: targetTop,
        behavior: "smooth",
      });
    }
  };

  return (
    <>
      {videoTrigger && <HowItWorksVideo trigger={videoTrigger} onClose={() => setVideoTrigger(null)} />}
      <MobileHomeView onOpenVideo={setVideoTrigger}>
        <LandingSections mobile onVideo={setVideoTrigger} />
      </MobileHomeView>
      <div className={cn("min-h-screen bg-[#f6fbf8] text-ink-900 selection:bg-emerald-100 selection:text-emerald-900 antialiased", mobile.page, responsive.desktop, layout.page)}>
      {/* 1. Clean Airy Sticky Navbar */}
      <header
        data-scrolled={isScrolled}
        className={cn(
          "sticky top-0 z-50 transition-[background-color,border-color,box-shadow] duration-300 ease-out",
          isScrolled
            ? "border-b border-emerald-100/90 bg-white/95 backdrop-blur-xl shadow-[0_10px_28px_-14px_rgba(2,44,34,0.12)]"
            : "border-b border-emerald-100/70 bg-white/92 backdrop-blur-md shadow-none",
        )}
      >
        <div
          data-home-container="header"
          className={cn(
            "flex items-center justify-between gap-2 xl:gap-3 h-16 sm:h-[72px]", mobile.headerRow, layout.container,
          )}
        >
          <div className={cn("flex shrink-0 items-center", mobile.logo)}>
            <BrandLogo variant="classic" />
          </div>

          {/* Desktop Navigation Links (Constant font weight + sliding underline indicator) */}
          <nav ref={navRef} className={cn("relative hidden items-center gap-1 xl:gap-4 lg:flex", layout.navigation)}>
            <span
              aria-hidden="true"
              style={{
                transform: `translate3d(${navIndicator.left}px, 0, 0)`,
                width: `${navIndicator.width}px`,
                opacity: navIndicator.ready ? 1 : 0,
                transition:
                  "transform 320ms cubic-bezier(0.22, 1, 0.36, 1), width 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease",
              }}
              className="pointer-events-none absolute inset-y-0 left-0 z-0 will-change-transform"
            >
              <span className="absolute inset-x-1 xl:inset-x-3.5 bottom-0.5 h-[2.5px] rounded-full bg-[#047857]" />
            </span>
            {navLinks.map((item) => {
              const isActive = activeNav === item.id;
              return (
                <a
                  key={item.id}
                  ref={(el) => {
                    navLinkRefs.current[item.id] = el;
                  }}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavClick(item.id, item.href, performance.now());
                  }}
                  className={cn(
                    "relative z-10 px-1 xl:px-3.5 py-2 text-[13px] xl:text-[14.5px] font-semibold whitespace-nowrap transition-colors duration-200 cursor-pointer select-none",
                    isActive
                      ? "text-[#065f46]"
                      : "text-slate-600 hover:text-[#047857]",
                  )}
                >
                  {item.label}
                  {isActive && !navIndicator.ready && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-1 xl:inset-x-3.5 bottom-0.5 h-[2.5px] rounded-full bg-[#047857]"
                    />
                  )}
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 xl:gap-3 shrink-0">
            {/* Crisp Pill Language Switcher */}
            <div
              className={cn(
                "relative grid grid-cols-2 items-center p-0.5 rounded-full border border-slate-200/90 bg-slate-50/90 text-xs xl:text-[13px] font-semibold select-none h-9 xl:h-10",
                mobile.language,
              )}
            >
              <span
                aria-hidden="true"
                style={{
                  transform: lang === "bn" ? "translate3d(100%, 0, 0)" : "translate3d(0, 0, 0)",
                }}
                className="pointer-events-none absolute inset-y-0.5 left-0.5 w-[calc(50%-0.125rem)] rounded-full bg-white shadow-xs ring-1 ring-emerald-200/70 will-change-transform motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(.22,1,.32,1)]"
              />
              <button
                type="button"
                onClick={() => setLang("en")}
                aria-pressed={lang === "en"}
                className={cn(
                  "relative z-10 cursor-pointer rounded-full text-[11px] xl:text-[12.5px] font-bold transition-colors duration-200 leading-none px-2.5 xl:px-3.5 py-1.5 text-center",
                  lang === "en" ? "text-[#047857]" : "text-slate-500 hover:text-slate-900",
                )}
              ><UiText source={"EN"} /></button>
              <button
                type="button"
                onClick={() => setLang("bn")}
                aria-pressed={lang === "bn"}
                className={cn(
                  "relative z-10 cursor-pointer rounded-full text-[11px] xl:text-[12.5px] font-bold transition-colors duration-200 leading-none px-2.5 xl:px-3.5 py-1.5 text-center",
                  lang === "bn" ? "text-[#047857]" : "text-slate-500 hover:text-slate-900",
                )}
              >
                {tx("বাংলা")}</button>
            </div>

            {!session && (
              <Link
                href={ROUTES.auth.login}
                className="hidden sm:inline-flex items-center rounded-full text-xs xl:text-sm font-semibold whitespace-nowrap text-[#022c22] hover:text-[#047857] bg-white hover:bg-emerald-50/60 border border-slate-200/90 transition-all duration-200 px-4 xl:px-5 h-9 xl:h-10 shadow-2xs active:scale-95 touch-manipulation cursor-pointer"
              >
                {t.nav.login}
              </Link>
            )}

            <Link
              href={primaryHref}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#065f46] hover:bg-[#047857] text-xs xl:text-sm font-semibold whitespace-nowrap text-white shadow-[0_8px_20px_-8px_rgba(6,95,70,0.52)] transition-all duration-200 active:scale-95 h-9 xl:h-10 px-4 xl:px-5"
            >
              <span>{session ? tx("Continue to dashboard") : t.nav.join}</span>
              <ArrowRight className="size-3.5 xl:size-4" />
            </Link>

            {/* Mobile Hamburger Menu Button - Prominent, never pushed off-screen */}
            <button
              type="button"
              ref={menuTrigger}
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              className={cn(
                "grid place-items-center rounded-xl border border-slate-300/80 bg-white text-slate-800 shadow-xs lg:hidden hover:bg-slate-50 active:scale-90 cursor-pointer transition-all duration-200 touch-manipulation shrink-0",
                isScrolled ? "size-9" : "size-9.5", mobile.menu,
              )}
              aria-label={tx("Toggle Navigation Menu")}
              aria-expanded={isMobileMenuOpen}
            >
              {isMobileMenuOpen ? <X className="size-5.5 text-emerald-800" /> : <Menu className="size-5.5 text-slate-900" />}
            </button>
          </div>
        </div>

        {/* Mobile Slide-down Drawer */}
        {isMobileMenuOpen && (
          <div ref={menuPanel} className={cn("origin-panel border-t border-slate-200/60 bg-white/98 backdrop-blur-2xl px-4 py-5 shadow-2xl lg:hidden overflow-y-auto overscroll-contain touch-pan-y", isScrolled ? "max-h-[calc(var(--app-dvh)-3.75rem)]" : "max-h-[calc(var(--app-dvh)-4.75rem)] sm:max-h-[calc(var(--app-dvh)-5.25rem)]")}>
            <nav className="grid gap-1.5">
              {navLinks.map((item) => (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavClick(item.id, item.href, performance.now());
                  }}
                  className={`rounded-xl px-3.5 py-3 text-sm font-heading font-bold transition-all select-none touch-manipulation active:scale-98 ${
                    activeNav === item.id
                      ? "bg-emerald-50 text-emerald-800 font-black border border-emerald-200/60 shadow-xs"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="mt-4 border-t border-slate-100 pt-4 space-y-2.5">
              <a
                href={ROUTES.auth.login}
                onClick={() => setIsMobileMenuOpen(false)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-600 py-3.5 text-xs font-black uppercase tracking-wider text-white shadow-md font-heading active:scale-98 cursor-pointer touch-manipulation"
              >
                <span className="inline-flex items-center gap-2"><KeyRound className="size-4" />{t.nav.login} {" "}{tx("করুন (ড্যাশবোর্ড)")}</span>
                <ArrowRight className="size-4" />
              </a>

              {/* 1-Tap Direct Role Portal Access */}
              <div className="grid grid-cols-3 gap-1.5">
                <Link
                  href="/login?next=/donor/dashboard"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex flex-col items-center justify-center gap-1 rounded-xl border border-emerald-100 bg-emerald-50/80 p-2 text-center text-[11px] font-bold text-emerald-900 active:scale-95"
                >
                  <Utensils className="size-4 text-emerald-700" />
                  <span>{tx("ডোনার")}</span>
                </Link>
                <Link
                  href="/login?next=/ngo/dashboard"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex flex-col items-center justify-center gap-1 rounded-xl border border-teal-100 bg-teal-50/80 p-2 text-center text-[11px] font-bold text-teal-900 active:scale-95"
                >
                  <Building2 className="size-4 text-teal-700" />
                  <span>{tx("এনজিও")}</span>
                </Link>
                <Link
                  href="/login?next=/volunteer/dashboard"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex flex-col items-center justify-center gap-1 rounded-xl border border-amber-100 bg-amber-50/80 p-2 text-center text-[11px] font-bold text-amber-900 active:scale-95"
                >
                  <Bike className="size-4 text-amber-700" />
                  <span>{tx("ভলান্টিয়ার")}</span>
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Link
                  href={ROUTES.auth.roleSelection}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-3 text-xs font-bold text-slate-700 font-heading active:scale-98 touch-manipulation"
                >
                  {t.nav.join}
                </Link>
                <a
                  href="#faq"
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 py-3 text-xs font-bold text-emerald-800 font-heading active:scale-98 shadow-xs touch-manipulation"
                >
                  {isBn ? tx("সাধারণ জিজ্ঞাসা") : tx("Project help")}
                </a>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* 2. Hero Section with Background Image & Intact Right Column */}
      {/* 2. Clean Light-Emerald Sunlit Hero Section */}
      <DesktopHero
        onOpenVideo={setVideoTrigger}
        language={lang}
        isLoggedIn={Boolean(session)}
        dashboardHref={primaryHref}
      />

      <LandingSections onVideo={setVideoTrigger} />
    </div></>
  );
}
