"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, Radio, Repeat } from "lucide-react";
import { useMockAuth, getRoleLandingRoute } from "@/features/auth/mock-auth";
import { UserRole } from "@/lib/constants/roles";
import { cn } from "@/lib/utils";
import { useUiText } from "@/lib/i18n/use-ui-text";

const ROLES = [
  { label: "Donor", role: UserRole.DONOR, email: "donor@sharebite.demo", pass: "Demo1234" },
  { label: "NGO", role: UserRole.NGO, email: "ngo@sharebite.demo", pass: "Demo1234" },
  { label: "Rider", role: UserRole.VOLUNTEER, email: "volunteer@sharebite.demo", pass: "Demo1234" },
  { label: "Admin", role: UserRole.ADMIN, email: "admin", pass: "admin123" },
] as const;

const DemoUpdates = createContext({ liveStatus: "connecting", lastEvent: "" });

// Keep one stream per portal, including while the mobile drawer is closed.
export function DemoUpdatesProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { session } = useMockAuth();
  const [liveStatus, setLiveStatus] = useState<"connecting" | "live">("connecting");
  const [lastEvent, setLastEvent] = useState("");

  useEffect(() => {
    if (!session) return;
    const source = new EventSource("/api/events/stream");
    source.addEventListener("connected", () => setLiveStatus("live"));
    source.addEventListener("rescue", (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as { summary?: string };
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

  return <DemoUpdates.Provider value={{ liveStatus, lastEvent }}>{children}</DemoUpdates.Provider>;
}

type Placement = "sidebar" | "drawer" | "floating";

export function DemoRoleSwitcher({ placement = "floating" }: { placement?: Placement }) {
  const control = <RoleMenu placement={placement} />;
  return placement === "floating" ? <DemoUpdatesProvider>{control}</DemoUpdatesProvider> : control;
}

function RoleMenu({ placement }: { placement: Placement }) {
  const inNavigation = placement !== "floating";
  const pathname = usePathname() ?? "";
  const tx = useUiText();
  const { session } = useMockAuth();
  const isFocusedMobileFlow =
    /\/(new|edit|tracking|confirm-delivery|distribution)\/?$/.test(pathname) ||
    pathname.includes("/missions/");
  const [busyRole, setBusyRole] = useState<string | null>(null);
  const { liveStatus, lastEvent } = useContext(DemoUpdates);
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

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
    setBusyRole(target.role);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: target.email, password: target.pass, remember: true }),
      });
      if (!response.ok) return;
      if (typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel("sharebite-auth");
        channel.postMessage("changed");
        channel.close();
      }
      setOpen(false);
      window.location.assign(getRoleLandingRoute(target.role));
    } finally {
      setBusyRole(null);
    }
  }

  return (
    <div
      ref={container}
      data-testid="demo-role-switcher"
      className={cn(
        inNavigation
          ? cn("relative shrink-0", placement === "sidebar" ? "mx-3 mb-3" : "mt-3")
          : "pointer-events-none fixed bottom-[calc(5.8rem+env(safe-area-inset-bottom))] right-3 z-40 max-w-[calc(100vw-1.5rem)] flex-col items-end gap-2 sm:right-4 lg:bottom-4",
        !inNavigation && (isFocusedMobileFlow ? "hidden lg:flex" : "flex"),
      )}
    >
      {!inNavigation && !minimized && lastEvent && (
        <div className="pointer-events-auto max-w-xs rounded-xl border border-emerald-300 bg-emerald-950/95 px-3.5 py-2 text-xs font-medium text-emerald-100 shadow-lg backdrop-blur">
          <span className="font-bold text-emerald-300">Live: </span>
          {lastEvent}
        </div>
      )}

      {inNavigation && (
        <button
          ref={trigger}
          type="button"
          data-testid="demo-role-toggle"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className={cn(
            "flex min-h-11 w-full items-center gap-2.5 rounded-xl border px-3 text-sm! font-semibold! transition-colors",
            placement === "sidebar"
              ? "border-white/15 bg-white/5 text-white/90 hover:bg-white/10 aria-expanded:bg-white/15"
              : "border-[var(--role-border)] bg-[var(--role-soft)] text-[var(--role-ink)]",
          )}
        >
          <Repeat size={17} aria-hidden="true" />
          {tx("Demo roles")}
          <span aria-hidden="true" className={cn("ml-auto size-1.5 rounded-full", liveStatus === "live" ? "bg-emerald-400" : "bg-amber-500")} />
          <ChevronDown size={16} aria-hidden="true" className={cn("motion-safe:transition-transform", !open && "rotate-180")} />
        </button>
      )}
      {!minimized && open && (
        <div className={cn(
          "pointer-events-auto rounded-2xl border border-slate-200 bg-white/95 p-2.5 shadow-xl backdrop-blur-md",
          inNavigation && "absolute inset-x-0 bottom-full z-10 mb-2 max-h-[calc(100dvh-9rem)] overflow-y-auto overscroll-contain",
        )}>
          {!inNavigation && (
            <p className="px-2 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {tx("Demo roles")}
            </p>
          )}
          <div className="grid grid-cols-2 gap-1.5">
            {ROLES.map((item) => {
              const current = session?.role === item.role;
              return (
                <button
                  key={item.role}
                  type="button"
                  disabled={Boolean(busyRole)}
                  onClick={() => void switchTo(item)}
                  className={cn(
                    "min-h-11 rounded-xl px-3 py-2 text-sm! font-semibold! transition",
                    current
                      ? "bg-[var(--role-accent,#047857)] text-white"
                      : "bg-slate-100 text-slate-800 hover:bg-[var(--role-soft,#ecfdf5)]",
                  )}
                >
                  {busyRole === item.role ? "…" : tx(item.label)}
                </button>
              );
            })}
          </div>
          {inNavigation && (
            <div className="mt-2 flex items-center gap-2 border-t border-line px-2 pt-2 text-xs text-muted-600">
              <Radio size={14} className="shrink-0" />
              {liveStatus === "live" ? tx("Live updates") : tx("Connecting…")}
            </div>
          )}
          {inNavigation && lastEvent && <p className="break-words px-2 pt-1 text-xs text-ink-700">{lastEvent}</p>}
        </div>
      )}

      {!inNavigation && (minimized ? (
        <button
          type="button"
          aria-label="Expand live status and role switcher"
          onClick={() => setMinimized(false)}
          className="pointer-events-auto inline-flex min-h-11 items-center gap-1.5 rounded-full border border-emerald-500/40 bg-[#03241b]/90 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-md backdrop-blur-md hover:bg-[#063c2e] transition cursor-pointer"
        >
          <Radio
            className={cn(
              "size-3",
              liveStatus === "live" ? "text-emerald-400 animate-pulse" : "text-amber-300",
            )}
          />
          <span>{liveStatus === "live" ? "Live" : "Sync"}</span>
        </button>
      ) : (
        <div className="pointer-events-auto inline-flex items-center overflow-hidden rounded-full border border-emerald-500/40 bg-[#03241b]/95 backdrop-blur-md text-[11px] sm:text-xs font-bold text-white shadow-lg">
          <button
            type="button"
            ref={trigger}
            data-testid="demo-role-toggle"
            aria-label={tx("Demo roles")}
            aria-expanded={open}
            onClick={() => setOpen((prev) => !prev)}
            className="inline-flex min-h-10 lg:min-h-8 items-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:pl-3.5 sm:pr-2.5 sm:py-2 hover:bg-[#063c2e] transition cursor-pointer"
          >
            <Radio
              className={cn(
                "size-3 sm:size-3.5",
                liveStatus === "live" ? "text-emerald-400 animate-pulse" : "text-amber-300",
              )}
            />
            <span>
              {liveStatus === "live" ? "Live" : "Sync"}
              <span className="hidden sm:inline">{liveStatus === "live" ? " Sync" : "ing"}</span>
            </span>
            <span className="text-white/40">|</span>
            <Repeat className="size-3 sm:size-3.5 text-amber-300" />
            <span>
              Switch<span className="hidden sm:inline"> Role</span>
            </span>
          </button>
          <button
            type="button"
            aria-label="Minimize role switcher"
            onClick={() => {
              setOpen(false);
              setMinimized(true);
            }}
            className="grid min-h-10 min-w-8 lg:min-h-8 place-items-center border-l border-white/15 text-white/75 hover:bg-[#063c2e] hover:text-white transition cursor-pointer"
          >
            <ChevronDown className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
