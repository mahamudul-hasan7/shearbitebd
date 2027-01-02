"use client";

import { useMenuOrigin } from "@/components/motion/menu-origin";
import { useEffect, useId, useRef, useState } from "react";
import { focusedPortalPath } from "@/components/navigation/navigation-state";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRightLeft, Bike, Building2, HandHeart, ShieldCheck } from "lucide-react";
import { useMockAuth, getRoleLandingRoute } from "@/features/auth/mock-auth";
import { UserRole } from "@/lib/constants/roles";
import { useUiText } from "@/lib/i18n/use-ui-text";
import styles from "./demo-role-switcher.module.css";

const ROLES = process.env.NEXT_PUBLIC_DEMO_BUILD === "true" ? [
  { label: "Donor", icon: HandHeart, role: UserRole.DONOR, email: "donor@sharebite.demo", pass: "Demo1234" },
  { label: "NGO", icon: Building2, role: UserRole.NGO, email: "ngo@sharebite.demo", pass: "Demo1234" },
  { label: "Rider", icon: Bike, role: UserRole.VOLUNTEER, email: "volunteer@sharebite.demo", pass: "Demo1234" },
  { label: "Admin", icon: ShieldCheck, role: UserRole.ADMIN, email: "admin", pass: "admin123" },
] as const : [];

export function DemoRoleSwitcher({ hideOnMobile = false, inHeader = false }: { hideOnMobile?: boolean; inHeader?: boolean }) {
  const tx = useUiText();
  const panelId = useId();
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const panel = useMenuOrigin(open, trigger);
  const [busyRole, setBusyRole] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const { session, demoMode } = useMockAuth();
  const [liveStatus, setLiveStatus] = useState<"connecting" | "live">("connecting");
  const [lastEvent, setLastEvent] = useState("");

  // Keep the shortcut near its corner, clearing nearby buttons and counters.
  // Reposition after scrolling stops so the hit target stays still during a gesture.
  useEffect(() => {
    const button = trigger.current;
    const root = container.current;
    if (inHeader || !button || !root || open) return;
    let pending: number;
    function position() {
      if (!button || !root || !button.offsetWidth || root.matches(":hover")) return;
      const box = button.getBoundingClientRect();
      const zoom = box.height / button.offsetHeight;
      const base = box.bottom + (parseFloat(root.style.getPropertyValue("--lift")) || 0) * zoom;
      const floor = Math.max(window.innerHeight / 2 + box.height, base - 140);
      const obstacles = Array.from(document.querySelectorAll(
        "main :is(button, a, input, select, textarea, summary, time, strong, [role=button], [role=timer])"
      ), node => node.getBoundingClientRect()).filter(r =>
        r.right > box.left - 4 && r.left < box.right && r.top < base + 4 && r.bottom > floor - box.height
      ).sort((a,b) => b.bottom - a.bottom);
      let bottom = base;
      for (const r of obstacles) {
        if (r.bottom <= bottom - box.height - 4 || r.top > bottom + 4) continue;
        if (r.top - 6 < floor) break;
        bottom = r.top - 6;
      }
      root.style.setProperty("--lift", (base - bottom) / zoom + "px");
    }
    function schedule() {
      clearTimeout(pending);
      pending = window.setTimeout(position, 100);
    }
    const resize = new ResizeObserver(schedule);
    resize.observe(document.body);
    resize.observe(button);
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    return () => {
      clearTimeout(pending);
      resize.disconnect();
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
    };
  }, [pathname, demoMode, open, inHeader]);

  // Keep live updates connected even when focused mobile tasks hide the control.
  useEffect(() => {
    if (!session) return;
    const source = new EventSource("/api/events/stream");
    source.addEventListener("connected", () => setLiveStatus("live"));
    source.addEventListener("rescue", (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as { type?: string; summary?: string };
        if (data.type === "incident.updated" || data.type === "rescue.closed") {
          window.dispatchEvent(new Event("sharebite:review-changed"));
        }
        if (data.summary) setLastEvent(data.summary);
        window.dispatchEvent(new Event("sharebite:live-update"));
        router.refresh();
      } catch {
        // Ignore malformed payloads.
      }
    });
    source.onerror = () => setLiveStatus("connecting");
    return () => source.close();
  }, [session, router]);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape, true);
    const desktop = window.matchMedia("(min-width: 1024px)");
    const dismissOnResize = () => setOpen(false);
    desktop.addEventListener("change", dismissOnResize);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape, true);
      desktop.removeEventListener("change", dismissOnResize);
    };
  }, [open]);

  async function switchTo(target: (typeof ROLES)[number]) {
    if (busyRole) return;
    setFailed(false);
    setBusyRole(target.role);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: target.email, password: target.pass, remember: true }),
      });
      if (!response.ok) {
        setFailed(true);
        return;
      }
      if (typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel("sharebite-auth");
        channel.postMessage("changed");
        channel.close();
      }
      setOpen(false);
      window.location.assign(getRoleLandingRoute(target.role));
    } catch {
      setFailed(true);
    } finally {
      setBusyRole(null);
    }
  }

  if (!demoMode || !ROLES.length || focusedPortalPath(pathname)) return null;
  return (
    <div
      ref={container}
      data-testid="demo-role-switcher"
      className={styles.switcher} data-header={inHeader || undefined}
      data-hide-mobile={hideOnMobile || pathname.startsWith("/volunteer/missions/")}
    >
      <button
        ref={trigger}
        type="button"
        data-testid="demo-role-toggle"
        className={styles.trigger}
        aria-label={tx("Quick Switch")}
        title={tx("Quick Switch")}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          setFailed(false);
          setOpen((prev) => !prev);
        }}
      >
        <ArrowRightLeft size={18} aria-hidden="true" />
        <span className="hidden lg:inline">{tx("Quick Switch")}</span>
      </button>
      {open && (
        <div ref={panel} id={panelId} role="group" aria-label={tx("Quick Switch")} className={styles.panel}>
          <p className="mb-2 px-1 text-sm font-bold text-ink-900">{tx("Quick Switch")}</p>
          <div className="grid grid-cols-2 gap-1.5">
            {ROLES.map((item) => (
              <button
                key={item.role}
                type="button"
                aria-current={session?.role === item.role ? "true" : undefined}
                disabled={Boolean(busyRole)}
                onClick={() => void switchTo(item)}
                className={styles.choice}
              >
                <item.icon size={16} aria-hidden="true" />
                {busyRole === item.role ? "…" : tx(item.label)}
              </button>
            ))}
          </div>
          {failed && (
            <p role="alert" className="mt-2 text-xs text-red-700">{tx("Could not sign in. Please try again.")}</p>
          )}
          <div className="mt-2.5 flex items-center gap-2 px-1 text-xs text-muted-600">
            <span aria-hidden="true" className={liveStatus === "live" ? "size-1.5 rounded-full bg-emerald-600" : "size-1.5 rounded-full bg-amber-500"} />
            {liveStatus === "live" ? tx("Live updates") : tx("Connecting…")}
          </div>
          {lastEvent && <p className="break-words px-1 pt-1 text-xs text-ink-700">{lastEvent}</p>}
        </div>
      )}
    </div>
  );
}
