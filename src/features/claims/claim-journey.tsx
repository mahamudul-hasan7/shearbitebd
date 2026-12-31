"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { RescueLocationMap } from "@/components/maps/rescue-location-map";
import { RescueJourneyLayout } from "@/components/rescue/rescue-journey-layout";
import { RescueMapDisclosure } from "@/components/rescue/rescue-map-disclosure";
import { MissionMapSheet } from "@/features/volunteer-dashboard/mission-map-sheet";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { isCoordinates } from "@/lib/locations";
import type { ClaimCoordinationDetails } from "@/services";

export type ClaimMapStop = "pickup" | "delivery";

export function ClaimJourney({
  details,
  pickupLabel,
  deliveryLabel,
  action,
  progress,
  status,
  stop,
  onStop,
}: {
  details: ClaimCoordinationDetails;
  pickupLabel: string;
  deliveryLabel?: string;
  action: ReactNode;
  progress: ReactNode;
  status: string;
  stop?: ClaimMapStop;
  onStop: (stop?: ClaimMapStop) => void;
}) {
  const tx = useUiText();
  const { claim, donation } = details;
  const pickup = donation.pickup.exactAddress?.coordinates;
  const delivery = details.deliveryAddress?.coordinates;
  const hasPickup = isCoordinates(pickup);
  const hasDelivery = isCoordinates(delivery);
  const active = claim.status === "ASSIGNED" || claim.status === "PICKED_UP";
  const [expanded, setExpanded] = useState(false);
  const target = (stop === "pickup" ? hasPickup : hasDelivery)
    ? stop
    : undefined;
  const mapOpen =
    !!target ||
    (expanded &&
      (hasPickup || hasDelivery || isCoordinates(claim.riderCoordinates)));

  // Move the same form between the page and the sheet. Remounting it would
  // lose typed digits or an issued QR, and two instances could both submit.
  const [host] = useState(() => {
    if (typeof document === "undefined") return null;
    const element = document.createElement("div");
    element.className = "grid min-w-0 gap-3";
    return element;
  });
  const home = useRef<HTMLDivElement>(null);
  const attachHome = useCallback(
    (node: HTMLDivElement | null) => {
      home.current = node;
      if (node && host) node.append(host);
    },
    [host],
  );
  const attachSheet = useCallback(
    (node: HTMLDivElement | null) => {
      if (host) (node ?? home.current)?.append(host);
    },
    [host],
  );

  return (
    <RescueJourneyLayout
      action={
        <div ref={attachHome} className="min-w-0">
          {host ? createPortal(action, host) : action}
        </div>
      }
      progress={progress}
      map={
        <RescueMapDisclosure
          featured={active}
          expanded={mapOpen}
          pickupLabel={pickupLabel}
          deliveryLabel={deliveryLabel}
          showPickup={hasPickup ? () => onStop("pickup") : undefined}
          showDelivery={hasDelivery ? () => onStop("delivery") : undefined}
        >
          <RescueLocationMap
            pickup={hasPickup ? pickup : undefined}
            delivery={hasDelivery ? delivery : undefined}
            pickupLabel={pickupLabel}
            deliveryLabel={deliveryLabel}
            liveRiderCoordinates={claim.riderCoordinates}
            riderLocationAt={claim.riderLocationAt}
            riderLocationSharing={claim.riderLocationSharing}
            riderName={details.volunteer?.displayName}
            routeStage={claim.routeStage}
            panel={{
              desktopExpand: true,
              stop: target,
              hasContactCards: true,
              open: mapOpen,
              onOpenChange: (value) => {
                setExpanded(value);
                if (!value) onStop();
              },
              content: (route) => (
                <MissionMapSheet
                  title={donation.title}
                  status={status}
                  stage={claim.status + ":" + claim.routeStage}
                >
                  <div className="mx-auto grid w-full max-w-6xl min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:py-2">
                    <div ref={attachSheet} className="min-w-0" />
                    <div className="grid min-w-0 gap-3">
                      {route}
                      {details.volunteer?.phone &&
                        claim.status === "PICKED_UP" && (
                          <a
                            className="rounded-xl bg-white p-4 text-center font-semibold text-emerald-900"
                            href={`tel:${details.volunteer.phone}`}
                          >
                            {tx("Call volunteer")}
                          </a>
                        )}
                    </div>
                  </div>
                </MissionMapSheet>
              ),
            }}
          />
        </RescueMapDisclosure>
      }
    />
  );
}
