"use client";
import { useUiText } from "@/lib/i18n/use-ui-text";

import { LocationMap, type MapLocation } from "@/components/maps/location-map";
import type { NGODiscoveryItem } from "@/services";

export function RealInteractiveMap({
  items,
  selectedId,
  onSelect,
}: {
  items: NGODiscoveryItem[];
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  const tx = useUiText();
  const points: MapLocation[] = items.flatMap(
    ({ donation, donorOrganization }) => {
      const point = donation.pickup.approximateCoordinates;
      return point
        ? [
            {
              id: donation.id,
              coordinates: point,
              label: donation.title,
              description: `${donorOrganization} · ${donation.pickup.approximateArea} · ${tx("{0} meals", donation.quantity.estimatedMeals)}`,
              approximate: true,
              pinLabel: tx("{0} meals",donation.quantity.estimatedMeals),
            },
          ]
        : [];
    },
  );
  return (
    <LocationMap
      points={points}
      selectedId={selectedId}
      onSelect={onSelect}
      className="max-md:h-[clamp(275px,34svh,350px)] h-[clamp(185px,35svh,330px)] lg:h-[clamp(360px,52svh,600px)]"
      label={tx("Available donations map")}
    />
  );
}
