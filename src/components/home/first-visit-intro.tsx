"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bike, HeartHandshake, Leaf, Loader2, Sparkles, Utensils, WifiOff, X } from "lucide-react";
import { useUiText } from "@/lib/i18n/use-ui-text";
import styles from "./first-visit-intro.module.css";

const INTRO_SESSION_KEY = "sharebite_intro_seen";
const MIN_SHOWCASE_MS = 1650;
const SLOW_NETWORK_HINT_MS = 2200;
const MAX_WAIT_MS = 8500;
const EXIT_DURATION_MS = 560;

type IntroPhase = "hidden" | "show" | "exit";

async function waitForPageAssets(signal: AbortSignal) {
  if (signal.aborted) return;

  if (document.readyState !== "complete") {
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      window.addEventListener("load", done, { once: true });
      signal.addEventListener("abort", () => {
        window.removeEventListener("load", done);
        resolve();
      }, { once: true });
    });
  }

  if (signal.aborted) return;

  try {
    if (document.fonts?.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
      ]);
    }
  } catch {
    // Ignore font readiness failures.
  }

  if (signal.aborted) return;

  const leadImage = document.querySelector<HTMLImageElement>('img[data-active="true"], [data-testid="hero-story-media"] img');
  if (leadImage && !leadImage.complete) {
    await Promise.race([
      leadImage.decode().catch(() => undefined),
      new Promise<void>((resolve) => window.setTimeout(resolve, 2500)),
    ]);
  }
}

export function FirstVisitIntro() {
  const tx = useUiText();
  const [phase, setPhase] = useState<IntroPhase>("hidden");
  const [slowNetwork, setSlowNetwork] = useState(false);
  const [offline, setOffline] = useState(false);
  const exitTimerRef = useRef<number | null>(null);

  const dismiss = useCallback(() => {
    delete document.documentElement.dataset.sbIntro;
    setPhase((current) => (current === "show" ? "exit" : current));
    if (exitTimerRef.current !== null) return;
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      setPhase("hidden");
    }, EXIT_DURATION_MS);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      delete document.documentElement.dataset.sbIntro;
      return;
    }
    try {
      if (window.sessionStorage.getItem(INTRO_SESSION_KEY) === "1") {
        delete document.documentElement.dataset.sbIntro;
        return;
      }
      window.sessionStorage.setItem(INTRO_SESSION_KEY, "1");
    } catch {
      // Ignore storage access errors in restricted browsing contexts.
    }

    const controller = new AbortController();
    let innerFrame = 0;

    const frame = window.requestAnimationFrame(() => {
      setOffline(!window.navigator.onLine);
      setPhase("show");
      innerFrame = window.requestAnimationFrame(() => {
        delete document.documentElement.dataset.sbIntro;
      });
    });

    const minShowcase = new Promise<void>((resolve) => {
      const id = window.setTimeout(resolve, MIN_SHOWCASE_MS);
      controller.signal.addEventListener("abort", () => window.clearTimeout(id), { once: true });
    });

    const slowHintTimer = window.setTimeout(() => {
      if (!controller.signal.aborted) {
        setOffline(!window.navigator.onLine);
        setSlowNetwork(true);
      }
    }, SLOW_NETWORK_HINT_MS);

    const maxWaitTimer = window.setTimeout(() => {
      if (!controller.signal.aborted) dismiss();
    }, MAX_WAIT_MS);

    void Promise.all([minShowcase, waitForPageAssets(controller.signal)]).then(() => {
      if (!controller.signal.aborted) dismiss();
    });

    const onNetworkChange = () => setOffline(!window.navigator.onLine);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("online", onNetworkChange);
    window.addEventListener("offline", onNetworkChange);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      controller.abort();
      window.cancelAnimationFrame(frame);
      if (innerFrame) window.cancelAnimationFrame(innerFrame);
      window.clearTimeout(slowHintTimer);
      window.clearTimeout(maxWaitTimer);
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      window.removeEventListener("online", onNetworkChange);
      window.removeEventListener("offline", onNetworkChange);
      window.removeEventListener("keydown", onKeyDown);
      delete document.documentElement.dataset.sbIntro;
    };
  }, [dismiss]);

  if (phase === "hidden") return null;

  return (
    <div
      className={styles.overlay}
      data-testid="first-visit-intro"
      data-phase={phase}
      role="status"
      aria-label={tx("Welcome intro")}
    >
      <div className={styles.vignette} aria-hidden="true" />
      <div className={styles.lightBeam} aria-hidden="true" />
      <div className={styles.letterboxTop} aria-hidden="true" />
      <div className={styles.letterboxBottom} aria-hidden="true" />

      <div className={styles.particles} aria-hidden="true">
        <span className={`${styles.particle} ${styles.p1}`} />
        <span className={`${styles.particle} ${styles.p2}`} />
        <span className={`${styles.particle} ${styles.p3}`} />
        <span className={`${styles.particle} ${styles.p4}`} />
        <span className={`${styles.particle} ${styles.p5}`} />
      </div>

      <button
        type="button"
        className={styles.skipButton}
        onClick={dismiss}
        data-testid="skip-intro-button"
      >
        <X size={15} aria-hidden="true" />
        <span>{tx("Skip intro")}</span>
      </button>

      <div className={styles.stage}>
        <div className={styles.beaconWrap}>
          <span className={styles.bloom} aria-hidden="true" />
          <span className={styles.orbitArc} aria-hidden="true" />
          <span className={styles.ringPulse} aria-hidden="true" />
          <div className={styles.emblem}>
            <HeartHandshake size={42} strokeWidth={1.85} aria-hidden="true" />
            <span className={styles.leafBadge} aria-hidden="true">
              <Leaf size={13} strokeWidth={2.4} />
            </span>
          </div>
        </div>

        <span className={styles.eyebrow}>
          <Sparkles size={13} aria-hidden="true" />
          <span>{tx("Smart Food Rescue Network · Bangladesh")}</span>
        </span>

        <p className={`${styles.wordmark} font-heading`}>
          <span className={styles.brandGradient}>{tx("ShareBite")}</span>
          <span className={styles.bdTag}>BD</span>
        </p>

        <div className={styles.hairline} aria-hidden="true" />

        <p className={styles.tagline}>{tx("Share Extra Food, Stop Waste.")}</p>

        <div className={styles.journey} aria-hidden="true">
          <span className={`${styles.node} ${styles.n1}`}>
            <span className={styles.nodeIcon}>
              <Utensils size={12} />
            </span>
            <span>{tx("Donor")}</span>
          </span>
          <span className={styles.connector}>
            <span className={styles.connectorFill1} />
          </span>
          <span className={`${styles.node} ${styles.nodeGold} ${styles.n2}`}>
            <span className={styles.nodeIcon}>
              <Bike size={12} />
            </span>
            <span>{tx("Rider")}</span>
          </span>
          <span className={styles.connector}>
            <span className={styles.connectorFill2} />
          </span>
          <span className={`${styles.node} ${styles.n3}`}>
            <span className={styles.nodeIcon}>
              <HeartHandshake size={12} />
            </span>
            <span>{tx("NGO")}</span>
          </span>
        </div>

        {(slowNetwork || offline) && (
          <div className={styles.networkStatus} data-testid="intro-network-status">
            {offline ? (
              <>
                <WifiOff size={14} aria-hidden="true" />
                <span>{tx("Offline — waiting for network...")}</span>
              </>
            ) : (
              <>
                <Loader2 size={14} className={styles.networkSpinner} aria-hidden="true" />
                <span>{tx("Slow connection — preparing page...")}</span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
