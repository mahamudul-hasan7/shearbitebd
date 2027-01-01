"use client";

import { anchorMenu } from "@/components/motion/menu-origin";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, Leaf, Menu, Play, X } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { HeroTitle } from "./hero-invitation";
import { LanguageSwitch } from "@/components/ui/language-switch";
import { HeroStoryMedia } from "./hero-story";
import { getRoleLandingRoute, useMockAuth } from "@/features/auth/mock-auth";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { ROUTES } from "@/lib/routes";
import styles from "./mobile-home-view.module.css";

const menuLinks = [
  { href: "#mobile-roles", label: "Choose how to help" },
  { href: "#mobile-process", label: "Rescue steps" },
  { href: "#mobile-food", label: "Find food for your NGO" },
  { href: "#mobile-standards", label: "Food Safety" },
  { href: "#mobile-impact", label: "Community Impact" },
  { href: "#mobile-reviews", label: "Demo reviews" },
  { href: "#mobile-faq", label: "Common questions" },
];

export function MobileHomeView({ onOpenVideo, children }: { children: React.ReactNode; onOpenVideo: (trigger: HTMLButtonElement) => void }) {
  const tx = useUiText();
  const router = useRouter();
  const { language } = useLanguage();
  const { session } = useMockAuth();
  const [menuState, setMenuState] = useState<"closed" | "open" | "closing">("closed");
  const menuOpen = menuState !== "closed";
  const dialog = useRef<HTMLDialogElement>(null);
  const menuPanel = useRef<HTMLDivElement>(null);
  const menuBackdrop = useRef<HTMLButtonElement>(null);
  const menuAnimations = useRef<Animation[]>([]);
  const closing = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const accountHref = session ? getRoleLandingRoute(session.role) : ROUTES.auth.login;
  const primaryHref = session ? accountHref : ROUTES.auth.roleSelection;
  const primaryLabel = session ? "Continue to dashboard" : "Join ShareBite";

  async function closeMenu() {
    const current = dialog.current;
    if (!current?.open || closing.current) return false;
    closing.current = true;
    setMenuState("closing");
    const panel = menuPanel.current;
    const backdrop = menuBackdrop.current;
    if (panel && backdrop && typeof panel.animate === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // Start from the visible position, including when closing during entry.
      const panelStyle = getComputedStyle(panel);
      const start = { opacity: panelStyle.opacity, transform: panelStyle.transform };
      const backdropOpacity = getComputedStyle(backdrop).opacity;
      menuAnimations.current.forEach((animation) => animation.cancel());
      const options: KeyframeAnimationOptions = { duration: 160, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" };
      const animations = [
        panel.animate([start, { opacity: 0, transform: "translateY(-10px) scale(.985)" }], options),
        backdrop.animate([{ opacity: backdropOpacity }, { opacity: 0 }], options),
      ];
      menuAnimations.current = animations;
      await Promise.allSettled(animations.map((animation) => animation.finished));
    }
    // Resize or unmount can already have closed this particular dialog.
    if (dialog.current !== current || !current.open) return false;
    current.close();
    setMenuState("closed");
    return true;
  }

  async function followMenuLink(event: MouseEvent<HTMLAnchorElement>, href: string) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!await closeMenu()) return;
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
    if (href.startsWith("#")) {
      window.history.pushState(window.history.state, "", href);
      window.requestAnimationFrame(() => {
        document.getElementById(href.slice(1))?.scrollIntoView({ behavior, block: "start" });
      });
    } else if (href === ROUTES.home) {
      router.push(href, { scroll: false });
      window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior }));
    } else router.push(href);
  }

  useEffect(() => {
    if (!menuOpen) return;
    const current = dialog.current;
    const opener = trigger.current;
    const previous = document.documentElement.style.overflow;
    closing.current = false;
    current?.showModal();
    anchorMenu(trigger.current, menuPanel.current);
    document.documentElement.style.overflow = "hidden";
    const panel = menuPanel.current;
    const backdrop = menuBackdrop.current;
    if (panel && backdrop && typeof panel.animate === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      menuAnimations.current = [
        panel.animate([{ opacity: 0, transform: "translateY(-10px) scale(.92)" }, { opacity: 1, transform: "translateY(0) scale(1)" }], { duration: 220, easing: "cubic-bezier(.16,1,.3,1)", fill: "both" }),
        backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: "ease-out", fill: "both" }),
      ];
    }
    const wide = window.matchMedia("(min-width:1024px)");
    const closeOnDesktop = () => { if (wide.matches) setMenuState("closed"); };
    wide.addEventListener("change", closeOnDesktop);
    return () => {
      wide.removeEventListener("change", closeOnDesktop);
      menuAnimations.current.forEach((animation) => animation.cancel());
      menuAnimations.current = [];
      closing.current = false;
      current?.close();
      document.documentElement.style.overflow = previous;
      opener?.focus({ preventScroll: true });
    };
  }, [menuOpen]);

  return <div className={styles.root} data-language={language} data-testid="mobile-landing">
    <header className={styles.header}>
      <BrandLogo variant="classic" className={styles.brand} />
      <div className={styles.headerActions}>
        <LanguageSwitch className={styles.language} touchFriendly />
        <button ref={trigger} type="button" className={styles.menuButton} aria-label={tx("Toggle Navigation Menu")} aria-expanded={menuState === "open"} aria-controls="mobile-home-menu" onClick={() => setMenuState("open")}><Menu size={22} aria-hidden="true" /></button>
      </div>
    </header>

    <main className={styles.main}>
      <section
        className={styles.hero}
        id="mobile-home"
        aria-labelledby="mobile-home-title"
      >
        <HeroStoryMedia className={styles.heroMedia} imageClassName={styles.heroImage} />
        <div className={styles.heroTop}>
          <p className={styles.eyebrow}><Leaf size={15} aria-hidden="true" />{language === "bn" ? "শেয়ারবাইট · বাংলাদেশ" : "ShareBite · Bangladesh"}</p>
        </div>
        <div className={styles.heroContent}>
          <HeroTitle mobile />
          <div className={styles.heroActions}>
            <Link className={styles.heroAction} href={primaryHref}>{tx(primaryLabel)}<ArrowUpRight size={20} aria-hidden="true" /></Link>
            {!session && <Link href={accountHref} className={styles.signIn}>{tx("Log in")}</Link>}
            <button
              type="button"
              className={styles.heroProcessLink}
              aria-haspopup="dialog"
              onClick={event => onOpenVideo(event.currentTarget)}
            >
              <span className={styles.heroProcessBadge}><Play size={14} aria-hidden="true" /></span>
              <span>{tx("Watch demo video")}</span>
            </button>
          </div>
        </div>
      </section>

    </main>
    {children}

    {menuOpen && <dialog id="mobile-home-menu" ref={dialog} className={styles.dialog} data-state={menuState} aria-label={tx("Navigation menu")} onCancel={(event) => { event.preventDefault(); void closeMenu(); }}>
      <button ref={menuBackdrop} type="button" className={styles.backdrop} tabIndex={-1} aria-label={tx("Close menu")} onClick={() => { void closeMenu(); }} />
      <div ref={menuPanel} className={styles.menuPanel}><div className={styles.menuHeading}><BrandLogo variant="classic" className={styles.brand} onClick={(event) => { void followMenuLink(event, ROUTES.home); }} /><button type="button" className={styles.menuButton} aria-label={tx("Close menu")} onClick={() => { void closeMenu(); }} autoFocus><X size={21} /></button></div>
        <nav>{menuLinks.map((link) => <a key={link.href} href={link.href} onClick={(event) => { void followMenuLink(event, link.href); }}>{tx(link.label)}<ArrowRight size={16} aria-hidden="true" /></a>)}</nav>
        <Link className={styles.menuAccount} href={accountHref} onClick={(event) => { void followMenuLink(event, accountHref); }}>{tx(session ? "My account" : "Sign in")}<ArrowRight size={17} aria-hidden="true" /></Link>
      </div>
    </dialog>}
  </div>;
}
