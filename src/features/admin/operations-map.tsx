"use client";

import { MapPin, MapPinOff } from "lucide-react";
import { LocationMap, type MapLocation } from "@/components/maps/location-map";
import { useUiText } from "@/lib/i18n/use-ui-text";
import type { AdminRescue } from "@/lib/db/admin";
import s from "./admin.module.css";

export function OverviewMap({
  rows,
  review,
}: {
  rows: AdminRescue[];
  review: (row: AdminRescue) => void;
}) {
  const tx = useUiText();
  const points = rows.flatMap((row) =>
    row.pickupPoint
      ? [
          {
            id: row.id,
            coordinates: row.pickupPoint,
            label: row.title,
            description: row.pickupArea,
          },
        ]
      : [],
  );
  return (
    <div className={s.mapBody}>
      {points.length > 0 ? (
        <>
          <LocationMap
            points={points}
            className={s.miniMap}
            label="Pickup locations"
            onSelect={(id) => {
              const row = rows.find((item) => item.id === id);
              if (row) review(row);
            }}
          />
          <p>{tx("Select a pickup pin to review a rescue.")}</p>
        </>
      ) : (
        <MissingPin empty={!rows.length} />
      )}
      {rows
        .filter((row) => !row.pickupPoint)
        .map((row) => (
          <button key={row.id} type="button" className={s.areaLink} onClick={() => review(row)}>
            <MapPin size={16} />
            {row.pickupArea} · {row.title}
          </button>
        ))}
    </div>
  );
}

function MissingPin({ empty = false }: { empty?: boolean }) {
  const tx = useUiText();
  return (
    <div className={s.noPin}>
      <MapPinOff size={26} />
      {tx(empty ? "No active rescues at the moment." : "No saved pin for this location.")}
    </div>
  );
}

export function StopMap({
  row,
}: {
  row: Pick<AdminRescue, "title" | "pickupPoint"> & Partial<AdminRescue>;
}) {
  const tx = useUiText();
  const points: MapLocation[] = [];
  if (row.pickupPoint)
    points.push({
      id: "pickup",
      coordinates: row.pickupPoint,
      label: row.title,
      description: row.pickupAddress,
      approximate: !row.ngo,
    });
  if (row.deliveryPoint)
    points.push({
      id: "delivery",
      coordinates: row.deliveryPoint,
      label: row.ngo || tx("Destination"),
      description: row.deliveryAddress,
    });
  if (!points.length) return <MissingPin />;
  return (
    <>
      <LocationMap
        expandable
        desktopExpand
        points={points}
        className={s.stopMap}
        showLegend
        label="Rescue map"
      />
      {!row.ngo && <small>{tx("Approximate pickup area")}</small>}
      {row.ngo && !row.deliveryPoint && <small>{tx("Destination pin unavailable")}</small>}
      {!row.pickupPoint && <small>{tx("Pickup pin unavailable")}</small>}
    </>
  );
}
