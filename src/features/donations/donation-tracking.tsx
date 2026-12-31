"use client";
import { useState } from "react";
import { DonationPhoto } from "@/components/donation/donation-photo";
import { MissionChat } from "@/components/mission-chat/mission-chat";
import { DemoBadge } from "@/components/ui/demo-badge";
import { RescueMapDisclosure } from "@/components/rescue/rescue-map-disclosure";
import { StatusBadge } from "@/components/ui/status-badge";
import { pickupDeadline } from "@/lib/pickup-deadline";
import { TrackingContacts, TrackingDeadline, TrackingReference, RiderSearch, TrackingHelp } from "./tracking-panels";
import css from "./tracking.module.css";
import { DistributionEvidence } from "@/components/donation/distribution-evidence";
import { MissionMapSheet } from "@/features/volunteer-dashboard/mission-map-sheet";
import { RefreshCw } from "lucide-react";
import { useMockAuth } from "@/features/auth/mock-auth";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { useLanguage } from "@/lib/i18n/language-context";
import { PortalShell } from "@/components/layout/portal-shell";
import { Button } from "@/components/ui/button";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { RescueProgress } from "@/components/progress/rescue-progress";
import { RescueLocationMap } from "@/components/maps/rescue-location-map";
import { PickupEstimate } from "@/features/claims/self-pickup-panel";
import { HandoverCodePanel } from "@/components/donation/handover-code-panel";
import { RescueNextAction } from "@/components/rescue/rescue-next-action";
import { rescueNextStep } from "@/lib/rescue-next-step";
import { ROUTES } from "@/lib/routes";
import { isMissionChatClosed } from "@/lib/constants/statuses";
import { useDonationTracking } from "./use-donation-tracking";
import { formatAddress } from "@/features/claims/claim-presentation";
import styles from "@/components/rescue/rescue-coordination.module.css";
export function DonationTracking({ donationId }: { donationId: string }) {
  const {session} = useMockAuth();
  const [mapExpanded, setMapExpanded] = useState(false);
  const tx = useUiText(),
    { language } = useLanguage(),
    { state, refresh } = useDonationTracking(donationId);
  const data = state.data,
    donation = data?.donation,
    claim = data?.claim;
  const pickupLabel = donation?.pickup.exactAddress
    ? formatAddress(donation.pickup.exactAddress)
    : donation?.pickup.approximateArea || "";
  const deliveryLabel = data?.deliveryAddress
    ? formatAddress(data.deliveryAddress)
    : data?.receiverNgo?.name;
  const model = rescueNextStep({
    role: "donor",
    status: claim?.status || donation?.status || "AVAILABLE",
    routeStage: claim?.routeStage,
  });
  const nextActionModel =
    claim?.selfPickup && claim.status === "PICKED_UP"
      ? { ...model, description: "The NGO has collected the food." }
      : model;
  const status = claim?.status || donation?.status;
  const waiting = status === "RESERVED" && !claim?.selfPickup && !claim?.volunteerProfileId;
  const liveMap = status === "ASSIGNED" || status === "PICKED_UP";
  const mapKey = donationId + (liveMap ? "-live" : "-preview");
  const [previousMap, setPreviousMap] = useState(mapKey);
  if (previousMap !== mapKey) {
    setPreviousMap(mapKey);
    setMapExpanded(false);
  }
  const deadline = donation && pickupDeadline(donation.safePickupDeadline, donation.pickup.windowEnd);
  const pending = status && ["PUBLISHED", "AVAILABLE", "RESERVED", "ASSIGNED"].includes(status);
  const contactCards = data && <TrackingContacts data={data} />;
  return (
    <PortalShell
      role="donor"
      profileName={session?.displayName || "Donor"}
      activeHref={ROUTES.donor.donations}
      title={tx("Rescue tracking")}
      description={tx(
        "Saved checkpoints show the same food journey across donor, NGO and volunteer accounts.",
      )}
      backHref={ROUTES.donor.donation(donationId)}
      backClassName={styles.rescueBack}
      backLabel={tx("Donation details")}
      notificationHref={ROUTES.donor.notifications}
      compactHeader
      headerClassName={styles.rescueHeader}
      actionsClassName="flex items-center gap-3"
      actions={
        <>
        <Button
          variant="outline"
          className={styles.rescueRefresh}
          aria-label={tx("Refresh")}
          title={tx("Refresh")}
          onClick={refresh}
          leftIcon={<RefreshCw size={16} />}
        >
          {tx("Refresh")}
        </Button>
        </>
      }
    >
      <div className={styles.workspace}>
        {!data && !state.error && (
          <LoadingSpinner label={tx("Loading rescue tracking…")} />
        )}
        {state.error && (
          <div role="alert" data-error="true" className={styles.notice}>
            <p>
              {tx(
                data
                  ? "Showing saved tracking details. Refresh to reconnect."
                  : "Rescue tracking could not load. Try again.",
              )}
            </p>
            <Button variant="outline" onClick={refresh}>
              {tx("Try again")}
            </Button>
          </div>
        )}
        {data && donation && (
          <div className={css.layout} data-testid="rescue-journey-layout" data-view="tracking">
            <div className={css.primary}>
              <div className={styles.rescueIdentity}>
                <div className={styles.summaryPhoto}><DonationPhoto thumbnail donation={donation} fill sizes="96px" className="object-cover"/></div>
                <div className={styles.summaryInfo}>
                  <div className={css.meta}>
                    <StatusBadge status={donation.status} />
                    <TrackingReference key={donation.id} id={donation.id} />
                  </div>
                  <h2>{donation.title}<DemoBadge show={donation.isDemo} /></h2>
                  <p>
                    {tx(
                      "{0} estimated meals",
                      donation.quantity.estimatedMeals.toLocaleString(
                        language === "bn" ? "bn-BD" : "en-BD",
                      ),
                    )}
                  </p>
                </div>
                {claim && session && (
                  <MissionChat
                    key={`${session.id}:${claim.id}`}
                    userId={session.id}
                    claimId={claim.id}
                    title={donation.title}
                    closed={isMissionChatClosed(claim.status)}
                  />
                )}
              </div>
              <div className={css.progress}>
                <RescueProgress
                  footer={waiting && deadline && <RiderSearch data={data} deadline={deadline} stale={!!state.error} />}
                  journey
                  collapsibleSteps
                  selfPickup={claim?.selfPickup}
                  status={claim?.status || donation.status}
                  routeStage={claim?.routeStage}
                  publishedAt={donation.publishedAt}
                  reservedAt={claim?.reservedAt}
                  assignedAt={claim?.assignedAt}
                  pickedUpAt={claim?.pickedUpAt}
                  deliveredAt={claim?.deliveredAt}
                  distributedAt={claim?.distributedAt}
                  updatedAt={claim?.updatedAt || donation.updatedAt}
                  cancellationReason={donation.cancellationReason}
                  stale={state.status === "error"}
                />
              </div>
              <div className={css.map} id="tracking-map">
                <RescueMapDisclosure key={liveMap ? "live" : "preview"} featured={liveMap} pickupLabel={pickupLabel} deliveryLabel={deliveryLabel}>
                  <RescueLocationMap focused
                    panel={{
                      open: mapExpanded,
                      onOpenChange: setMapExpanded,
                      content: (details) => (
                        <MissionMapSheet
                          title={donation.title}
                          status={tx(nextActionModel.title)}
                          stage={claim?.routeStage || nextActionModel.action}
                        >
                          <PickupEstimate claim={claim} />
                          <RescueNextAction
                            model={nextActionModel}
                            stale={state.status === "error"}
                          />
                          {details}
                          {contactCards}
                        </MissionMapSheet>
                      ),
                    }}
                    pickup={donation.pickup.exactAddress?.coordinates}
                    delivery={data.deliveryAddress?.coordinates}
                    pickupLabel={pickupLabel}
                    deliveryLabel={deliveryLabel}
                    liveRiderCoordinates={claim?.riderCoordinates}
                    riderLocationAt={claim?.riderLocationAt}
                    riderLocationSharing={claim?.riderLocationSharing}
                    riderName={data.volunteer?.name}
                    routeStage={claim?.routeStage}
                    deadlineIso={
                      claim?.routeStage === "cargo_loaded" || claim?.routeStage === "en_route_dropoff" || claim?.routeStage === "at_dropoff"
                        ? donation.safePickupDeadline
                        : deadline
                    }
                  />
                </RescueMapDisclosure>
              </div>
            </div>
            <div className={css.side}>
              {pending && deadline && <TrackingDeadline deadline={deadline} assigned={liveMap} />}
              {!waiting && <div className={css.action}>
                {data.distribution ? (
                  <DistributionEvidence record={data.distribution} />
                ) : claim && model.action === "PICKUP_CODE" ? (
                  <><PickupEstimate claim={claim}/>
                  <HandoverCodePanel selfPickup={claim.selfPickup}
                    key={claim.id}
                    claimId={claim.id}
                    kind="PICKUP"
                    riderArrived={claim.routeStage === "at_pickup"}
                  /></>
                ) : (
                  <RescueNextAction model={nextActionModel} stale={state.status === "error"} />
                )}
              </div>}
              {contactCards}
              <TrackingHelp data={data} />
            </div>
          </div>
        )}
      </div>
    </PortalShell>
  );
}
