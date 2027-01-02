"use client";

import { useMenuOrigin } from "@/components/motion/menu-origin";
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { focusedPortalPath } from "@/components/navigation/navigation-state";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRightLeft, Bike, Building2, HandHeart, ShieldCheck } from "lucide-react";
import { useMockAuth, getRoleLandingRoute } from "@/features/auth/mock-auth";
import { UserRole } from "@/lib/constants/roles";
import { useUiText } from "@/lib/i18n/use-ui-text";
import styles from "./demo-role-switcher.module.css";

const POS_KEY = "sharebite_quick_switch_pos";
const EDGE = 8;
const DRAG_THRESHOLD = 6;

type SwitchPos = { left: number; top: number };
type PanelAlign = { x: "left" | "right"; y: "up" | "down" };

function getZoom(button: HTMLElement) {
  if (!button.offsetHeight) return 1;
  const z = button.getBoundingClientRect().height / button.offsetHeight;
  return Number.isFinite(z) && z > 0 ? z : 1;
}

function clampPos(left: number, top: number, width: number, height: number, zoom: number): SwitchPos {
  const maxLeft = Math.max(EDGE, window.innerWidth / zoom - width - EDGE);
  const maxTop = Math.max(EDGE, window.innerHeight / zoom - height - EDGE);
  return {
    left: Math.round(Math.min(Math.max(EDGE, left), maxLeft)),
    top: Math.round(Math.min(Math.max(EDGE, top), maxTop)),
  };
}

function readPanelLayout(button: HTMLElement): { align: PanelAlign; maxHeight: number } {
  const box = button.getBoundingClientRect();
  const zoom = getZoom(button);
  const align: PanelAlign = {
    x: box.left + box.width / 2 < window.innerWidth / 2 ? "left" : "right",
    y: box.top + box.height / 2 < window.innerHeight / 2 ? "down" : "up",
  };
  const spacePx = align.y === "down" ? window.innerHeight - box.bottom - 18 : box.top - 18;
  return {
    align,
    maxHeight: Math.max(160, Math.round(spacePx / zoom)),
  };
}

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
  const [pos, setPos] = useState<SwitchPos | null>(null);
  const [panelAlign, setPanelAlign] = useState<PanelAlign>({ x: "right", y: "up" });
  const [panelMaxHeight, setPanelMaxHeight] = useState<number | null>(null);
  const loadedRef = useRef(false);
  const suppressClick = useRef(false);
  const suppressTimer = useRef<number | null>(null);
  const dragRef = useRef<{
    id: number;
    startX: number;
    startY: number;
    originLeft: number;
    originTop: number;
    zoom: number;
    width: number;
    height: number;
    moved: boolean;
    left: number;
    top: number;
  } | null>(null);

  useEffect(() => () => {
    if (suppressTimer.current !== null) clearTimeout(suppressTimer.current);
  }, []);

  // Load any saved dragged position once the floating button mounts (client-only to avoid SSR mismatch).
  useLayoutEffect(() => {
    const button = trigger.current;
    if (inHeader || !demoMode || focusedPortalPath(pathname) || !button || loadedRef.current) return;
    loadedRef.current = true;
    try {
      const raw = window.localStorage.getItem(POS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<SwitchPos> | null;
      if (!parsed || typeof parsed.left !== "number" || typeof parsed.top !== "number") return;
      if (!Number.isFinite(parsed.left) || !Number.isFinite(parsed.top)) return;
      const zoom = getZoom(button);
      const box = button.getBoundingClientRect();
      const clamped = clampPos(parsed.left, parsed.top, box.width / zoom, box.height / zoom, zoom);
      setPos(clamped);
    } catch {
      // Ignore corrupt storage entries or restricted storage.
    }
  }, [inHeader, demoMode, pathname]);

  // Keep a custom dragged position reachable across window resizes and mobile/desktop breakpoints.
  useEffect(() => {
    const button = trigger.current;
    if (inHeader || !pos || !button) return;
    function reclamp() {
      if (!button || !pos || dragRef.current || !button.offsetWidth) return;
      const zoom = getZoom(button);
      const box = button.getBoundingClientRect();
      const next = clampPos(pos.left, pos.top, box.width / zoom, box.height / zoom, zoom);
      if (next.left !== pos.left || next.top !== pos.top) setPos(next);
    }
    const resize = new ResizeObserver(reclamp);
    resize.observe(button);
    window.addEventListener("resize", reclamp);
    return () => {
      resize.disconnect();
      window.removeEventListener("resize", reclamp);
    };
  }, [inHeader, pos]);

  // Update popup open direction and max-height so it never clips off-screen from any dragged corner.
  useLayoutEffect(() => {
    const button = trigger.current;
    if (inHeader || !button || !open) return;
    function updateLayout() {
      if (!button || !button.offsetWidth) return;
      const next = readPanelLayout(button);
      setPanelAlign(next.align);
      setPanelMaxHeight(next.maxHeight);
    }
    updateLayout();
    window.addEventListener("resize", updateLayout);
    return () => window.removeEventListener("resize", updateLayout);
  }, [inHeader, open, pos]);

  // Keep the shortcut near its corner, clearing nearby buttons and counters.
  // Skip auto-dodging once the user has dragged it to a custom position.
  useEffect(() => {
    const button = trigger.current;
    const root = container.current;
    if (inHeader || pos || !button || !root || open) return;
    let pending: number;
    function position() {
      if (!button || !root || !button.offsetWidth || dragRef.current || root.matches(":hover")) return;
      const box = button.getBoundingClientRect();
      const zoom = getZoom(button);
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
  }, [pathname, demoMode, open, inHeader, pos]);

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

  function handlePointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (inHeader || !event.isPrimary || event.button !== 0) return;
    const button = event.currentTarget;
    const box = button.getBoundingClientRect();
    const zoom = getZoom(button);
    try {
      button.setPointerCapture(event.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable.
    }
    dragRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originLeft: box.left / zoom,
      originTop: box.top / zoom,
      zoom,
      width: box.width / zoom,
      height: box.height / zoom,
      moved: false,
      left: box.left / zoom,
      top: box.top / zoom,
    };
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    const root = container.current;
    if (!drag || event.pointerId !== drag.id || !root) return;
    const dx = (event.clientX - drag.startX) / drag.zoom;
    const dy = (event.clientY - drag.startY) / drag.zoom;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      drag.moved = true;
      setOpen(false);
      root.dataset.dragging = "true";
      root.style.setProperty("--lift", "0px");
    }
    const next = clampPos(drag.originLeft + dx, drag.originTop + dy, drag.width, drag.height, drag.zoom);
    drag.left = next.left;
    drag.top = next.top;
    root.style.left = `${next.left}px`;
    root.style.top = `${next.top}px`;
    root.style.right = "auto";
    root.style.bottom = "auto";
  }

  function finishDrag(pointerId: number) {
    const drag = dragRef.current;
    if (!drag || pointerId !== drag.id) return;
    dragRef.current = null;
    const button = trigger.current;
    const root = container.current;
    try {
      if (button?.hasPointerCapture(pointerId)) button.releasePointerCapture(pointerId);
    } catch {
      // Ignore if already released.
    }
    if (root) delete root.dataset.dragging;
    if (!drag.moved) return;

    suppressClick.current = true;
    if (suppressTimer.current !== null) clearTimeout(suppressTimer.current);
    suppressTimer.current = window.setTimeout(() => {
      suppressClick.current = false;
      suppressTimer.current = null;
    }, 120);

    const finalPos: SwitchPos = { left: Math.round(drag.left), top: Math.round(drag.top) };
    setPos(finalPos);
    if (button) {
      const next = readPanelLayout(button);
      setPanelAlign(next.align);
      setPanelMaxHeight(next.maxHeight);
    }
    try {
      window.localStorage.setItem(POS_KEY, JSON.stringify(finalPos));
    } catch {
      // Ignore storage quota or restricted storage errors.
    }
  }

  function handleDoubleClick() {
    if (inHeader || !pos) return;
    try {
      window.localStorage.removeItem(POS_KEY);
    } catch {
      // Ignore storage errors.
    }
    const root = container.current;
    if (root) {
      root.style.left = "";
      root.style.top = "";
      root.style.right = "";
      root.style.bottom = "";
      root.style.removeProperty("--lift");
    }
    setOpen(false);
    setPos(null);
    setPanelAlign({ x: "right", y: "up" });
    setPanelMaxHeight(null);
  }

  if (!demoMode || !ROLES.length || focusedPortalPath(pathname)) return null;
  const switcherStyle = !inHeader && (pos || panelMaxHeight !== null)
    ? ({
        ...(pos
          ? {
              left: `${pos.left}px`,
              top: `${pos.top}px`,
              right: "auto",
              bottom: "auto",
              "--lift": "0px",
            }
          : null),
        ...(panelMaxHeight !== null ? { "--panel-max-h": `${panelMaxHeight}px` } : null),
      } as CSSProperties)
    : undefined;
  return (
    <div
      ref={container}
      data-testid="demo-role-switcher"
      className={styles.switcher}
      style={switcherStyle}
      data-header={inHeader || undefined}
      data-custom-pos={!inHeader && pos ? "true" : undefined}
      data-panel-x={!inHeader ? panelAlign.x : undefined}
      data-panel-y={!inHeader ? panelAlign.y : undefined}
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
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => finishDrag(event.pointerId)}
        onPointerCancel={(event) => finishDrag(event.pointerId)}
        onLostPointerCapture={(event) => finishDrag(event.pointerId)}
        onDoubleClick={handleDoubleClick}
        onClick={(event) => {
          if (suppressClick.current) {
            event.preventDefault();
            suppressClick.current = false;
            if (suppressTimer.current !== null) {
              clearTimeout(suppressTimer.current);
              suppressTimer.current = null;
            }
            return;
          }
          setFailed(false);
          setOpen((prev) => !prev);
        }}
      >
        <ArrowRightLeft size={18} aria-hidden="true" />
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
