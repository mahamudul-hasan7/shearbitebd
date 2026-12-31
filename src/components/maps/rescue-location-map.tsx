"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Clock3, Navigation, Play, Radio, Route, Square } from "lucide-react";
import { isLiveRiderFix } from "@/lib/rider-location";
import { useClock } from "@/lib/hooks/use-clock";
import { getUiLocale } from "@/lib/i18n/locale";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { LocationMap, type MapLocation } from "@/components/maps/location-map";
import { Button } from "@/components/ui/button";
import { distanceKm, isCoordinates, navigationUrl } from "@/lib/locations";
import { evaluateEtaDeadline } from "@/lib/routing";
import type { Coordinates } from "@/types/domain";

interface RouteSummary {
  path: Coordinates[];
  distanceKm: number;
  durationMin?: number;
  source: "osrm" | "straight" | "estimate";
}

export function RescueLocationMap({
  pickup,
  delivery,
  pickupLabel,
  deliveryLabel,
  liveRiderCoordinates,
  riderLocationAt,
  riderLocationSharing,
  riderName,
  routeStage,
  overview = false,
  focused = false,
  children,
  panel,
  deadlineIso,
}: {
  pickup?: Coordinates;
  delivery?: Coordinates;
  pickupLabel: string;
  deliveryLabel?: string;
  liveRiderCoordinates?: Coordinates;
  riderLocationAt?: string;
  riderLocationSharing?: boolean;
  riderName?: string;
  routeStage?: string;
  overview?: boolean;
  focused?: boolean;
  children?: ReactNode;
  panel?: {
    open: boolean;
    desktopExpand?: boolean;
    stop?: "pickup" | "delivery";
    showStop?: (stop: "pickup" | "delivery") => void;
    onOpenChange: (open: boolean) => void;
    content: (details: ReactNode) => ReactNode;
  };
  deadlineIso?: string;
}) {
  const tx = useUiText();
  const locale = getUiLocale();
  const [savedRoute, setSavedRoute] = useState<{ key: string; route: RouteSummary }>();
  const [riderRouteState, setRiderRouteState] = useState<{ targetKey: string; route: RouteSummary }>();
  const lastRiderFetch = useRef<{ coords: Coordinates; targetKey: string; at: number } | null>(null);
  const [simulating, setSimulating] = useState(false);
  const [simStep, setSimStep] = useState(0);

  const hasRiderPin = Boolean(liveRiderCoordinates && isCoordinates(liveRiderCoordinates));

  const points: MapLocation[] = useMemo(() => {
    const list: MapLocation[] = [];
    if (pickup) {
      list.push({
        id: "pickup",
        coordinates: pickup,
        label: tx("Pickup"),
        description: pickupLabel,
      });
    }
    if (delivery) {
      list.push({
        id: "delivery",
        coordinates: delivery,
        label: tx("Delivery"),
        description: deliveryLabel,
      });
    }
    return list;
  }, [pickup, delivery, pickupLabel, deliveryLabel, tx]);

  const routeKey =
    pickup && delivery
      ? `${pickup.latitude},${pickup.longitude}:${delivery.latitude},${delivery.longitude}`
      : undefined;
  const fallback = useMemo<RouteSummary | undefined>(() => {
    if (!pickup || !delivery) return undefined;
    const straightKm = distanceKm(pickup, delivery);
    return {
      path: [pickup, delivery],
      distanceKm: straightKm,
      source: "straight",
    };
  }, [pickup, delivery]);
  const route = savedRoute?.key === routeKey ? savedRoute?.route : fallback;

  useEffect(() => {
    if (!pickup || !delivery || !routeKey) return;
    const controller = new AbortController();
    const params = new URLSearchParams({
      fromLat: String(pickup.latitude),
      fromLng: String(pickup.longitude),
      toLat: String(delivery.latitude),
      toLng: String(delivery.longitude),
      profile: "driving",
    });
    fetch(`/api/routing?${params}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: RouteSummary | null) => {
        if (!controller.signal.aborted && json && Array.isArray(json.path) && json.path.length >= 2) {
          setSavedRoute({
            key: routeKey,
            route: {
              path: json.path,
              distanceKm: Number(json.distanceKm),
              durationMin: Number.isFinite(json.durationMin) ? json.durationMin : undefined,
              source: json.source === "osrm" ? "osrm" : "estimate",
            },
          });
        }
      })
      .catch(() => {
        // Keep straight-line fallback gracefully if offline.
      });

    return () => controller.abort();
  }, [pickup, delivery, routeKey]);

  const sampledPath = useMemo(() => {
    if (!route?.path || route.path.length < 2) return [];
    if (route.path.length >= 20) return route.path;
    const [a, b] = route.path;
    const steps = 24;
    return Array.from({ length: steps + 1 }, (_, i) => ({
      latitude: a.latitude + ((b.latitude - a.latitude) * i) / steps,
      longitude: a.longitude + ((b.longitude - a.longitude) * i) / steps,
    }));
  }, [route]);

  useEffect(() => {
    if (!simulating || hasRiderPin || sampledPath.length < 2) return;
    const timer = window.setInterval(() => {
      setSimStep((prev) => (prev + 1) % sampledPath.length);
    }, 350);
    return () => window.clearInterval(timer);
  }, [simulating, hasRiderPin, sampledPath]);

  const activeSimulating = simulating && !hasRiderPin;
  const riderCoordinates = hasRiderPin
    ? liveRiderCoordinates
    : activeSimulating && sampledPath.length > 0
      ? sampledPath[simStep % sampledPath.length]
      : undefined;

  const headingToDelivery = routeStage === "cargo_loaded" || routeStage === "en_route_dropoff" || routeStage === "at_dropoff";
  const nextStop = headingToDelivery ? delivery || pickup : pickup || delivery;
  const now = useClock();
  const fixTime = Date.parse(riderLocationAt || "");
  const ageMs = now !== null && Number.isFinite(fixTime) ? Math.max(0, now - fixTime) : undefined;
  const live = isLiveRiderFix(riderLocationSharing, riderLocationAt, now);
  const targetKey = nextStop ? `${headingToDelivery ? "d" : "p"}:${nextStop.latitude},${nextStop.longitude}` : "";

  useEffect(() => {
    if (!hasRiderPin || !live || !liveRiderCoordinates || !nextStop || !targetKey) return;
    const prev = lastRiderFetch.current;
    const nowMs = Date.now();
    if (
      prev &&
      prev.targetKey === targetKey &&
      distanceKm(prev.coords, liveRiderCoordinates) < 0.08 &&
      nowMs - prev.at < 20_000
    ) {
      return;
    }
    lastRiderFetch.current = { coords: liveRiderCoordinates, targetKey, at: nowMs };
    const controller = new AbortController();
    const params = new URLSearchParams({
      fromLat: String(liveRiderCoordinates.latitude),
      fromLng: String(liveRiderCoordinates.longitude),
      toLat: String(nextStop.latitude),
      toLng: String(nextStop.longitude),
      profile: "driving",
    });
    fetch(`/api/routing?${params}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: RouteSummary | null) => {
        if (!controller.signal.aborted && json && Array.isArray(json.path) && json.path.length >= 2) {
          setRiderRouteState({
            targetKey,
            route: {
              path: json.path,
              distanceKm: Number(json.distanceKm),
              durationMin: Number.isFinite(json.durationMin) ? json.durationMin : undefined,
              source: json.source === "osrm" ? "osrm" : "estimate",
            },
          });
        }
      })
      .catch(() => {
        // Keep straight-line distance/ETA fallback cleanly when offline.
      });
    return () => controller.abort();
  }, [hasRiderPin, live, liveRiderCoordinates, nextStop, targetKey]);

  const activeRiderRoute = hasRiderPin && live && riderRouteState?.targetKey === targetKey
    ? riderRouteState.route
    : undefined;
  const remainingKm =
    activeRiderRoute?.distanceKm ??
    (live && hasRiderPin && liveRiderCoordinates && nextStop
      ? distanceKm(liveRiderCoordinates, nextStop)
      : undefined);
  const remainingEtaMin =
    activeRiderRoute?.durationMin ??
    (remainingKm !== undefined
      ? Math.max(1, Math.round(((remainingKm * 1.3) / 18) * 60))
      : undefined);
  const activeEtaMin = hasRiderPin ? remainingEtaMin : route?.durationMin;
  const etaCheck = useMemo(
    () => (now !== null ? evaluateEtaDeadline(activeEtaMin, deadlineIso, now) : undefined),
    [activeEtaMin, deadlineIso, now],
  );
  const ageMinutes = Math.floor((ageMs ?? 0) / 60_000);
  const ageUnit = ageMinutes < 60 ? "minute" : ageMinutes < 1440 ? "hour" : "day";
  const ageValue = ageUnit === "minute" ? ageMinutes : Math.floor(ageMinutes / (ageUnit === "hour" ? 60 : 1440));
  const updatedTimeText = ageMs === undefined ? undefined : new Intl.RelativeTimeFormat(locale, { numeric: "auto" })
    .format(ageValue === 0 ? 0 : -ageValue, ageValue === 0 ? "second" : ageUnit);

  const details = (
    <>
      {hasRiderPin && liveRiderCoordinates && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/80 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-950"
          data-testid="live-rider-gps-banner"
          data-live={Boolean(live)}
        >
          <div className="flex items-center gap-2 font-bold">
            <span className="inline-flex size-6 items-center justify-center rounded-full bg-amber-500 text-white">
              <Radio className="size-3.5" />
            </span>
            <span>
              {tx(live ? "Live rider GPS active" : "Last known rider location")}
              {riderName ? ` · ${riderName}` : ""}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold text-amber-900">
            {remainingKm !== undefined && (
              <span>
                {tx(headingToDelivery ? "To delivery" : "To pickup")}:{" "}
                <strong>{tx("{0} km", remainingKm.toFixed(1))}</strong>
                {remainingEtaMin !== undefined && (
                  <>
                    {" · "}
                    <strong>{tx("ETA ~{0} min", remainingEtaMin)}</strong>
                  </>
                )}
              </span>
            )}
            <span className="tabular-nums">
              {liveRiderCoordinates.latitude.toFixed(4)}, {liveRiderCoordinates.longitude.toFixed(4)}
            </span>
            {updatedTimeText && <span>{updatedTimeText}</span>}
          </div>
        </div>
      )}

      <div className={children ? "grid min-w-0 items-start gap-2 grid-cols-2 has-[details[open]]:grid-cols-1 lg:grid-cols-1 lg:gap-3" : undefined}>
        <details open={!focused} className="min-w-0 open:grid open:gap-3">
          <summary className="min-h-11 cursor-pointer py-3 text-[13px] font-semibold text-emerald-800 lg:text-sm">{tx(children ? "Route details" : "Route and addresses")}</summary>
          <div className="grid gap-3">
            {route && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2 font-semibold text-emerald-950">
                  <Route className="size-4 text-emerald-700" />
                  <span>
                    {route.source === "osrm"
                      ? tx("Road route (OSRM)")
                      : route.source === "estimate"
                        ? tx("Estimated road route")
                        : tx("Straight-line distance")}
                    {" · "}
                    <strong>{tx("{0} km", route.distanceKm.toFixed(1))}</strong>
                    {route.durationMin !== undefined && (
                      <>
                        {" · "}
                        <strong>{tx("About {0} min by road", route.durationMin)}</strong>
                      </>
                    )}
                  </span>
                </div>
                {etaCheck && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      etaCheck.status === "late"
                        ? "bg-rose-100 text-rose-800"
                        : etaCheck.status === "tight"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-emerald-100 text-emerald-800"
                    }`}
                    data-testid="eta-deadline-badge"
                  >
                    {etaCheck.status === "late" ? (
                      <AlertTriangle className="size-3.5" />
                    ) : etaCheck.status === "tight" ? (
                      <Clock3 className="size-3.5" />
                    ) : (
                      <CheckCircle2 className="size-3.5" />
                    )}
                    {etaCheck.status === "late"
                      ? tx("ETA exceeds deadline ({0} min late)", Math.abs(etaCheck.minutesMargin))
                      : etaCheck.status === "tight"
                        ? tx("Tight window ({0} min margin)", etaCheck.minutesMargin)
                        : tx("On time ({0} min margin)", etaCheck.minutesMargin)}
                  </span>
                )}
                {!hasRiderPin && sampledPath.length > 1 && (
                  <Button
                    type="button"
                    size="sm"
                    variant={activeSimulating ? "primary" : "outline"}
                    leftIcon={
                      activeSimulating ? <Square className="size-3.5" /> : <Play className="size-3.5" />
                    }
                    onClick={() => {
                      setSimStep(0);
                      setSimulating((prev) => !prev);
                    }}
                  >
                    {activeSimulating ? tx("Stop route preview") : tx("Preview route animation")}
                  </Button>
                )}
              </div>
            )}
            {activeSimulating && (
              <p className="text-xs font-medium text-muted-600">{tx("Illustrated route preview")}</p>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/70 p-4">
                <h3 className="text-sm font-bold text-emerald-950">{tx("P · Pickup")}</h3>
                <p className="mt-1 text-sm text-emerald-900">{pickupLabel}</p>
                {pickup && panel?.showStop && !panel.open && (
                  <button type="button" aria-haspopup="dialog" className="flex min-h-11 items-center gap-2 text-sm font-bold text-emerald-800 max-md:min-h-[55px]"
                    aria-label={tx("View map") + " · " + tx("Pickup")}
                    onClick={() => panel.showStop?.("pickup")}>
                    <Navigation size={16} aria-hidden="true" />{tx("View map")}
                  </button>
                )}
                {!pickup && (
                  <p className="mt-2 text-xs text-amber-800">
                    {tx("Pickup pin not saved. Coordinate the location by phone.")}
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-amber-200/70 bg-amber-50/70 p-4">
                <h3 className="text-sm font-bold text-amber-950">{tx("D · Delivery")}</h3>
                <p className="mt-1 text-sm text-amber-900">
                  {deliveryLabel || tx("Delivery destination pending")}
                </p>
                {delivery && panel?.showStop && !panel.open && (
                  <button type="button" aria-haspopup="dialog" className="flex min-h-11 items-center gap-2 text-sm font-bold text-emerald-800 max-md:min-h-[55px]"
                    aria-label={tx("View map") + " · " + tx("Delivery")}
                    onClick={() => panel.showStop?.("delivery")}>
                    <Navigation size={16} aria-hidden="true" />{tx("View map")}
                  </button>
                )}
                {!delivery && (
                  <p className="mt-2 text-xs text-amber-800">{tx("Delivery pin not saved.")}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 text-sm font-bold text-emerald-800">
              {pickup && (
                <a
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 text-brand-800 hover:bg-emerald-50"
                  href={navigationUrl(pickup)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Navigation className="size-4" />
                  {tx("Navigate to pickup ↗")}
                </a>
              )}
              {delivery && (
                <a
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 text-brand-800 hover:bg-emerald-50"
                  href={navigationUrl(delivery, pickup)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Navigation className="size-4" />
                  {tx("Pickup to delivery directions ↗")}
                </a>
              )}
            </div>
          </div>
        </details>
        {children}
      </div>
    </>
  );

  if (overview) return (
    <LocationMap expandable
      points={points}
      routePath={route?.path}
      riderRoutePath={activeRiderRoute?.path}
      riderCoordinates={live ? liveRiderCoordinates : undefined}
      riderLabel={tx("Volunteer rider")}
      riderLive={Boolean(live)}
      pickupDone={headingToDelivery}
      activeStop={headingToDelivery ? "delivery" : "pickup"}
      showLegend={points.length > 0 || Boolean(live && liveRiderCoordinates)}
      className="h-[clamp(156px,26svh,300px)] lg:h-[clamp(510px,68svh,760px)]"
      label={tx("Pickup and delivery map")}
    />
  );
  return (
    <section className="grid min-w-0 gap-1 lg:gap-3" aria-label={tx("Rescue locations")}>
      {(points.length > 0 || riderCoordinates) && (
        <LocationMap expandable
          points={points}
          desktopExpand={panel?.desktopExpand}
          expandedStop={panel?.stop}
          expandedPanel={panel?.open ? panel.content(details) : undefined}
          onExpandedChange={panel?.onOpenChange}
          className={focused ? "max-md:h-[clamp(275px,34svh,350px)] h-[clamp(212px,28svh,350px)] lg:h-[clamp(360px,50svh,590px)]" : "h-80"}
          routePath={route?.path}
          riderRoutePath={activeRiderRoute?.path}
          riderCoordinates={riderCoordinates}
          riderLabel={riderName ? `${tx("Volunteer rider")}: ${riderName}` : tx("Volunteer rider")}
          riderLive={Boolean(live || activeSimulating)}
          pickupDone={headingToDelivery}
          activeStop={headingToDelivery ? "delivery" : "pickup"}
          showLegend={points.length > 0 || Boolean(riderCoordinates)}
          label={tx("Pickup and delivery map")}
        />
      )}
      {!panel?.open && details}
    </section>
  );
}
