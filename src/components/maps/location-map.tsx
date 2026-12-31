"use client";
import { useUiText } from "@/lib/i18n/use-ui-text";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Maximize2, X } from "lucide-react";
import type * as Leaflet from "leaflet";
import type { Coordinates } from "@/types/domain";
import { isCoordinates, navigationUrl } from "@/lib/locations";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import styles from "./location-map.module.css";

const PICKUP_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>';
const CHECK_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const DELIVERY_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/></svg>';
const BIKE_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg>';
const PIN_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="10" r="3"/><path d="M12 21.7C17.3 17 20 13 20 10a8 8 0 1 0-16 0c0 3 2.7 6.9 8 11.7Z"/></svg>';

export interface MapLocation {
  id: string;
  coordinates: Coordinates;
  label: string;
  description?: string;
  approximate?: boolean;
  approximateHint?: string;
  searchRadiusKm?: number;
  pinLabel?: string;
}

interface Props {
  desktopExpand?: boolean;
  /** Open the full map centered on a stop selected outside the map. */
  expandedStop?: "pickup" | "delivery";
  expandedPanel?: ReactNode;
  onExpandedChange?: (expanded: boolean) => void;
  points: MapLocation[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  onChoose?: (point: Coordinates) => void;
  routePath?: Coordinates[];
  riderRoutePath?: Coordinates[];
  riderCoordinates?: Coordinates;
  riderLabel?: string;
  riderLive?: boolean;
  pickupDone?: boolean;
  activeStop?: "pickup" | "delivery";
  showLegend?: boolean;
  className?: string;
  label?: string;
}

function acknowledgePin(element: HTMLElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  element.getAnimations().forEach((animation) => animation.cancel());
  element.animate(
    [
      { transform: "translateY(0)" },
      { transform: "translateY(-5px)", offset: 0.4 },
      { transform: "translateY(0)" },
    ],
    { duration: 360, easing: "cubic-bezier(.2,.7,.3,1)" },
  );
}

export function LocationMap({ expandable = false, ...props }: Props & { expandable?: boolean }) {
  if (!expandable) return <MapSurface {...props} />;
  return <ExpandableMap {...props} />;
}

function ExpandableMap(props: Props) {
  const tx = useUiText();
  const dialog = useRef<HTMLDialogElement>(null);
  const [manual, setManual] = useState(false);
  const expanded = manual || !!props.expandedStop;
  useEffect(() => {
    if (props.expandedStop && !dialog.current?.open) dialog.current?.showModal();
  }, [props.expandedStop]);
  const label = tx(props.label ?? "Location map");

  useEffect(() => {
    if (!expanded || props.desktopExpand) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const close = () => { if (desktop.matches) dialog.current?.close(); };
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, [expanded, props.desktopExpand]);
  return (
    <div className="relative min-w-0">
      <MapSurface {...props} />
      <button
        type="button"
        aria-label={tx("Expand map")}
        aria-haspopup="dialog"
        data-testid="expand-map"
        className={"absolute right-2 top-2 z-10 grid size-11 max-md:size-[55px] place-items-center rounded-xl border border-emerald-900/15 bg-white text-emerald-900 shadow-md" + (props.desktopExpand ? "" : " lg:hidden")}
        onClick={() => {
          dialog.current?.showModal();
          setManual(true);
          props.onExpandedChange?.(true);
        }}
      >
        <Maximize2 size={21} aria-hidden="true" />
      </button>
      <dialog
        ref={dialog}
        aria-label={label}
        data-fullscreen-map
        data-testid="expanded-map"
        className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-hidden overscroll-contain border-0 bg-white p-0 backdrop:bg-slate-950/50"
        onClose={event => {
          // React also delivers the close events of dialogs inside the mission panel.
          if (event.target !== event.currentTarget) return;
          setManual(false);
          props.onExpandedChange?.(false);
        }}
      >
        <div className="flex h-full flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
          <div className="flex shrink-0 items-center justify-between gap-2 bg-emerald-50 px-3 py-1.5 text-emerald-950">
            <h2 className="text-base font-bold">{label}</h2>
            <button
              type="button"
              aria-label={tx("Close map")}
              onClick={() => dialog.current?.close()}
              className="grid size-11 max-md:size-[55px] shrink-0 place-items-center rounded-xl border border-emerald-900/15 bg-white"
            >
              <X size={22} aria-hidden="true" />
            </button>
          </div>
          {expanded && (
            <div className="relative flex min-h-0 flex-1 flex-col overflow-clip">
              <MapSurface {...props} expanded className="min-h-0 flex-1" />
              {props.expandedPanel}
            </div>
          )}
        </div>
      </dialog>
    </div>
  );
}

function MapSurface({
  expanded = false,
  expandedStop,
  desktopExpand,
  expandedPanel,
  points,
  selectedId,
  onSelect,
  onChoose,
  routePath,
  riderRoutePath,
  riderCoordinates,
  riderLabel,
  riderLive = false,
  pickupDone = false,
  activeStop,
  showLegend = false,
  className = "h-80",
  label = "Location map",
}: Props & { expanded?: boolean }) {
  const tx = useUiText();
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const leaflet = useRef<typeof Leaflet | null>(null);
  const riderMarkerRef = useRef<Leaflet.Marker | null>(null);
  const riderGlideTimer = useRef<number | null>(null);
  const callbacks = useRef({ onSelect, onChoose });
  const viewKey = useRef("");
  const lastSelected = useRef<string | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [sizeKey, setSizeKey] = useState("");
  const [tileError, setTileError] = useState(false);
  const hasSheet = expanded && !!expandedPanel;

  useEffect(() => {
    callbacks.current = { onSelect, onChoose };
  }, [onSelect, onChoose]);

  useEffect(() => {
    let disposed = false;
    let observer: ResizeObserver | undefined;
    import("leaflet")
      .then((L) => {
        if (disposed || !container.current) return;
        leaflet.current = L;
        const instance = L.map(container.current, {
          scrollWheelZoom: false,
        }).setView([23.8103, 90.4125], 11);
        map.current = instance;
        // Keep attribution clear of the draggable mission sheet.
        if (hasSheet) instance.attributionControl.setPosition("topright");
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        })
          .on("tileerror", () => {
            if (!disposed) setTileError(true);
          })
          .addTo(instance);
        instance.on("click", (event: Leaflet.LeafletMouseEvent) => {
          const wrapped = event.latlng.wrap();
          const point = {
            latitude: Number(wrapped.lat.toFixed(6)),
            longitude: Number(wrapped.lng.toFixed(6)),
          };
          if (isCoordinates(point)) callbacks.current.onChoose?.(point);
        });
        observer = new ResizeObserver(() => {
          instance.invalidateSize({animate:false});
          const size = instance.getSize();
          setSizeKey(size.x + "x" + size.y);
        });
        observer.observe(container.current);
        setReady(true);
      })
      .catch(() => {
        if (!disposed)
          setError(
            "Map could not load. Use the address and coordinates below, or reload to retry.",
          );
      });
    return () => {
      disposed = true;
      if (riderGlideTimer.current !== null) {
        window.clearTimeout(riderGlideTimer.current);
        riderGlideTimer.current = null;
      }
      riderMarkerRef.current = null;
      observer?.disconnect();
      map.current?.remove();
      map.current = null;
    };
  }, [hasSheet]);

  useEffect(() => {
    const L = leaflet.current,
      instance = map.current;
    if (!ready || !L || !instance) return;
    const group = L.layerGroup().addTo(instance);
    const valid = points.filter((point) => isCoordinates(point.coordinates));

    const roadBounds = L.latLngBounds([]);
    if (routePath && routePath.length >= 2) {
      const latLngs: Leaflet.LatLngTuple[] = routePath.map((c) => [
        c.latitude,
        c.longitude,
      ]);
      if (expanded) latLngs.forEach(point => roadBounds.extend(point));
      const hasLiveSegment = Boolean(riderRoutePath && riderRoutePath.length >= 2);
      L.polyline(latLngs, {
        color: hasLiveSegment ? "#64748b" : "#059669",
        weight: hasLiveSegment ? 3.5 : 5,
        opacity: hasLiveSegment ? 0.55 : 0.85,
        dashArray: hasLiveSegment ? "6 7" : "8 6",
      }).addTo(group);
    }

    if (riderRoutePath && riderRoutePath.length >= 2) {
      const liveLatLngs: Leaflet.LatLngTuple[] = riderRoutePath.map((c) => [
        c.latitude,
        c.longitude,
      ]);
      if (expanded) liveLatLngs.forEach(point => roadBounds.extend(point));
      L.polyline(liveLatLngs, {
        color: "#d97706",
        weight: 5,
        opacity: 0.92,
      }).addTo(group);
    }

    const coverage = L.latLngBounds([]);
    for (const point of valid) {
      const position: Leaflet.LatLngTuple = [
        point.coordinates.latitude,
        point.coordinates.longitude,
      ];
      if (point.searchRadiusKm) {
        for (const radius of [3,5,10].filter(km=>km<=point.searchRadiusKm!)) {
          const zone = L.circle(position,{radius:radius*1000,color:"#00876c",weight:1,fillOpacity:0.10}).addTo(group);
          coverage.extend(zone.getBounds());
        }
      } else if (point.approximate)
        L.circle(position, {
          radius: 800,
          color: "#059669",
          weight: 1,
          fillOpacity: 0.08,
        }).addTo(group);
      const isPickup = point.id === "pickup";
      const isDelivery = point.id === "delivery";
      const isNamedPin = isPickup || isDelivery;
      const isActive = (isPickup && activeStop === "pickup" && !pickupDone) || (isDelivery && activeStop === "delivery");
      const iconContent = document.createElement("div");
      if (point.pinLabel) {
        const pill = document.createElement("span");
        pill.textContent = point.pinLabel;
        pill.style.cssText = `display:grid;place-items:center;width:78px;height:32px;border:2px solid white;border-radius:20px;background:${point.id === selectedId ? "#b45309" : isDelivery ? "#1d4ed8" : "#047857"};color:white;font-size:11px;font-weight:900;box-shadow:0 2px 8px #0006`;
        iconContent.append(pill);
      } else {
        iconContent.className = styles.pinWrap;
        const drop = document.createElement("span");
        drop.className = [
          styles.teardrop,
          point.id === selectedId
            ? styles.selected
            : isPickup
              ? pickupDone
                ? styles.pickupDone
                : styles.pickup
              : isDelivery
                ? styles.delivery
                : styles.generic,
          isActive ? styles.activeStop : "",
        ]
          .filter(Boolean)
          .join(" ");
        drop.innerHTML = isPickup
          ? pickupDone
            ? CHECK_SVG
            : PICKUP_SVG
          : isDelivery
            ? DELIVERY_SVG
            : PIN_SVG;
        iconContent.append(drop);
        if (isNamedPin) {
          const tag = document.createElement("span");
          tag.className = styles.pinTag;
          tag.textContent = isPickup ? tx("Pickup") : tx("NGO");
          iconContent.append(tag);
        }
      }
      const marker = L.marker(position, {
        icon: L.divIcon({
          html: iconContent,
          className: "sharebite-location-pin",
          iconSize: point.pinLabel ? [78, 32] : isNamedPin ? [68, isActive ? 60 : 56] : [36, 40],
          iconAnchor: point.pinLabel ? [39, 16] : isNamedPin ? [34, isActive ? 41 : 37] : [18, 37],
        }),
        title: point.label,
        alt: point.label,
        draggable: Boolean(onChoose),
        keyboard: true,
        zIndexOffset: isActive ? 250 : isNamedPin ? 150 : 0,
      }).addTo(group);

      const popup = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = point.label;
      popup.append(title);
      if (point.description) {
        const text = document.createElement("p");
        text.textContent = point.description;
        popup.append(text);
      }
      if (point.approximate) {
        const text = document.createElement("p");
        text.textContent = point.approximateHint ?? tx(
          "Approximate area; exact pickup pin unlocks after claim.",
        );
        popup.append(text);
      } else if (isNamedPin && !onChoose) {
        const link = document.createElement("a");
        link.className = styles.popupLink;
        link.href = navigationUrl(point.coordinates);
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = `${tx("Directions")} ↗`;
        popup.append(link);
      }
      marker.bindPopup(popup);
      marker.on("click", () => {
        acknowledgePin(iconContent);
        callbacks.current.onSelect?.(point.id);
      });
      if (point.id === selectedId && lastSelected.current !== selectedId)
        acknowledgePin(iconContent);
      marker.on("dragend", () => {
        const value = marker.getLatLng().wrap();
        callbacks.current.onChoose?.({
          latitude: Number(value.lat.toFixed(6)),
          longitude: Number(value.lng.toFixed(6)),
        });
      });
    }

    // The road may turn outside the rectangle between the two stops.
    // Refit on a new route or orientation, never on each live GPS fix.
    const routeKey = roadBounds.isValid() ? roadBounds.toBBoxString() : "";
    const nextKey = sizeKey + routeKey + JSON.stringify(
      valid.map((point) => [point.id, point.coordinates, point.searchRadiusKm]),
    );
    if (nextKey !== viewKey.current && valid.length) {
      viewKey.current = nextKey;
      const bounds = coverage.isValid() ? coverage : L.latLngBounds(
        valid.map((point) => [point.coordinates.latitude, point.coordinates.longitude]),
      );
      if (roadBounds.isValid()) bounds.extend(roadBounds);
      // Mirror the route bounds about the requested stop so centering the
      // destination never pushes the other end of the journey off screen.
      const stop = expanded && expandedStop && valid.find(point => point.id === expandedStop);
      if (stop) {
        const center = instance.project([stop.coordinates.latitude, stop.coordinates.longitude]);
        for (const corner of [bounds.getNorthEast(), bounds.getSouthWest()]) {
          bounds.extend(instance.unproject(center.multiplyBy(2).subtract(instance.project(corner))));
        }
      }
      instance.fitBounds(
        bounds,
        {
          padding: coverage.isValid() ? [8,8] : desktopExpand && activeStop ? [56, 72] : [48, 48],
          maxZoom: valid.some((point) => point.approximate) ? 13 : 16,
          animate: false,
        },
      );
    }
    const selected = valid.find((point) => point.id === selectedId);
    if (selected)
      instance.panTo(
        [selected.coordinates.latitude, selected.coordinates.longitude],
        {
          animate: !window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches,
        },
      );
    lastSelected.current = selectedId;
    return () => {
      group.remove();
    };
  }, [ready, expanded, expandedStop, desktopExpand, sizeKey, points, selectedId, onChoose, routePath, riderRoutePath, pickupDone, activeStop, tx]);

  // Keep the rider marker mounted across GPS updates so it glides smoothly instead of jumping.
  useEffect(() => {
    const L = leaflet.current,
      instance = map.current;
    if (!ready || !L || !instance) return;
    if (!riderCoordinates || !isCoordinates(riderCoordinates)) {
      if (riderMarkerRef.current) {
        riderMarkerRef.current.remove();
        riderMarkerRef.current = null;
      }
      return;
    }

    const riderWrap = document.createElement("div");
    riderWrap.className = styles.riderWrap;
    const riderEl = document.createElement("span");
    riderEl.className = `${styles.riderPin} ${riderLive ? styles.riderLive : ""}`;
    riderEl.innerHTML = BIKE_SVG;
    const riderTag = document.createElement("span");
    riderTag.className = styles.riderTag;
    riderTag.textContent = tx(riderLive ? "Live" : "Rider");
    riderWrap.append(riderEl, riderTag);

    const icon = L.divIcon({
      html: riderWrap,
      className: "sharebite-rider-pin",
      iconSize: [52, 56],
      iconAnchor: [26, 20],
    });
    const latLng: Leaflet.LatLngTuple = [riderCoordinates.latitude, riderCoordinates.longitude];
    const riderPopup = document.createElement("div");
    const riderTitle = document.createElement("strong");
    riderTitle.textContent = riderLabel || tx("Volunteer rider");
    const riderCoordsLine = document.createElement("p");
    riderCoordsLine.textContent = `${riderCoordinates.latitude.toFixed(5)}, ${riderCoordinates.longitude.toFixed(5)}`;
    riderPopup.append(riderTitle, riderCoordsLine);

    if (riderMarkerRef.current) {
      const marker = riderMarkerRef.current;
      const prev = marker.getLatLng();
      const moved =
        Math.abs(prev.lat - latLng[0]) > 0.00001 || Math.abs(prev.lng - latLng[1]) > 0.00001;
      marker.setIcon(icon);
      marker.setPopupContent(riderPopup);
      if (moved) {
        const el = marker.getElement();
        if (el) {
          el.classList.add(styles.riderGlide);
          if (riderGlideTimer.current !== null) window.clearTimeout(riderGlideTimer.current);
          riderGlideTimer.current = window.setTimeout(() => {
            marker.getElement()?.classList.remove(styles.riderGlide);
            riderGlideTimer.current = null;
          }, 900);
        }
        marker.setLatLng(latLng);
      }
    } else {
      riderMarkerRef.current = L.marker(latLng, {
        icon,
        title: riderLabel || tx("Volunteer rider"),
        zIndexOffset: 500,
      })
        .bindPopup(riderPopup)
        .addTo(instance);
    }
  }, [ready, riderCoordinates, riderLabel, riderLive, tx]);

  return (
    <div className={expanded ? "relative isolate flex min-h-0 flex-1 flex-col overflow-hidden bg-slate-100" : "relative isolate overflow-hidden rounded-2xl border border-slate-200 bg-slate-100"}>
      <div
        ref={container}
        role="region"
        aria-label={tx(label)}
        data-testid="location-map"
        className={`relative z-0 w-full ${styles.mapFrame} ${className}`}
      />
      {showLegend && ready && !error && (points.some((p) => p.id === "pickup" || p.id === "delivery") || riderCoordinates) && (
        <div
          aria-hidden="true"
          className={`${styles.legend} ${hasSheet ? styles.legendWithSheet : ""}`}
          data-testid="map-legend"
        >
          {points.some((p) => p.id === "pickup") && (
            <span className={styles.legendItem}>
              <span className={`${styles.dot} ${styles.dotPickup}`} />
              {tx("Pickup")}
            </span>
          )}
          {points.some((p) => p.id === "delivery") && (
            <span className={styles.legendItem}>
              <span className={`${styles.dot} ${styles.dotDelivery}`} />
              {tx("NGO")}
            </span>
          )}
          {riderCoordinates && (
            <span className={styles.legendItem}>
              <span className={`${styles.dot} ${styles.dotRider}`} />
              {tx("Rider")}
            </span>
          )}
        </div>
      )}
      {!ready && !error && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-slate-50">
          <LoadingSpinner label={tx("Loading map…")} />
        </div>
      )}
      {error && (
        <p role="alert" className="p-3 text-sm text-red-700">
          {tx(error)}
        </p>
      )}
      {tileError && (
        <p role="status" className="bg-amber-50 p-3 text-xs text-amber-900">
          {tx(
            "Map tiles could not load. Saved pins and address details are still available. Check your internet connection.",
          )}
        </p>
      )}
    </div>
  );
}
