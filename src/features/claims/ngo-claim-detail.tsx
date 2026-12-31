"use client";
import { pickupDeadline } from "@/lib/pickup-deadline";
import { getUiLocale } from "@/lib/i18n/locale";
import { MissionChat } from "@/components/mission-chat/mission-chat";
import { useClock } from "@/lib/hooks/use-clock";
import { useState } from "react";
import { isCoordinates } from "@/lib/locations";
import { RescueProgress } from "@/components/progress/rescue-progress";
import { ChevronDown, RefreshCw } from "lucide-react";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { useLanguage } from "@/lib/i18n/language-context";
import { useMockAuth } from "@/features/auth/mock-auth";
import { PortalShell } from "@/components/layout/portal-shell";
import { Button, ButtonLink } from "@/components/ui/button";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { DonationPhoto } from "@/components/donation/donation-photo";
import { RescueNextAction } from "@/components/rescue/rescue-next-action";
import { RescueContactCard } from "@/components/rescue/rescue-contact-card";
import { rescueNextStep } from "@/lib/rescue-next-step";
import { STORAGE_CONDITION_LABELS } from "@/lib/constants/domain";
import { isMissionChatClosed } from "@/lib/constants/statuses";
import { ROUTES } from "@/lib/routes";
import { SelfPickupPanel, PickupEstimate } from "./self-pickup-panel";
import { useNgoClaim } from "./use-ngo-claims";
import { ClaimJourney, type ClaimMapStop } from "./claim-journey";
import { ClaimVerificationPanel } from "./claim-verification-panel";
import { ClaimActionPanel } from "./claim-action-panel";
import { formatAddress } from "./claim-presentation";
import { IncidentPanel } from "@/features/incidents/incident-panel";
import styles from "@/components/rescue/rescue-coordination.module.css";
export function NGOClaimDetail({ claimId }: { claimId: string }) {
  const tx = useUiText(),
    { language } = useLanguage(),
    { session } = useMockAuth();
  const { state, busy, actionError, actionMessage, retry, releaseClaim } =
    useNgoClaim(claimId);
  const details = state.data,
    claim = details?.claim;
  const [mapStop, setMapStop] = useState<{ claimId: string; stop: ClaimMapStop }>();
  const showStop = (stop?: ClaimMapStop) => setMapStop(stop ? { claimId, stop } : undefined);
  const now = useClock();
  const expired = now !== null && details
    ? Date.parse(details.donation.safePickupDeadline) <= now
    : false;
  const model = rescueNextStep({
    role: "ngo",
    status: claim?.status || "RESERVED",
    routeStage: claim?.routeStage,
    receiptRecorded: details?.receiptRecorded,
    distributionBlocked: details?.distributionBlocked,
    expired,
  });
  const locale = language === "bn" ? "bn-BD" : "en-BD";
  const pickupLabel = details?.donation.pickup.exactAddress
    ? formatAddress(details.donation.pickup.exactAddress)
    : details?.donation.pickup.approximateArea || "";
  const deliveryLabel = details?.deliveryAddress
    ? formatAddress(details.deliveryAddress)
    : details?.receiverNgo?.name;
  return (
    <PortalShell
      role="ngo"
      activeHref={ROUTES.ngo.claims}
      title={tx("Claim coordination")}
      profileName={session?.displayName || "NGO"}
      notificationHref={ROUTES.ngo.notifications}
      backHref={ROUTES.ngo.claims}
      backClassName={styles.rescueBack}
      backLabel={tx("Back to claims")}
      compactHeader
      headerClassName={styles.rescueHeader}
      actions={
        <Button
          variant="outline"
          className={styles.rescueRefresh}
          aria-label={tx("Refresh")}
          title={tx("Refresh")}
          onClick={retry}
          leftIcon={<RefreshCw size={16} />}
        >
          {tx("Refresh")}
        </Button>
      }
    >
      <div className={styles.workspace}>
        {!details && !state.error && (
          <LoadingSpinner label={tx("Loading claim details")} />
        )}
        {state.error && (
          <div role="alert" className={styles.notice} data-error="true">
            <p>
              {tx(
                details
                  ? "Showing saved claim details. Refresh to reconnect before taking action."
                  : "Claim details could not load. Try again.",
              )}
            </p>
            <Button variant="outline" onClick={retry}>
              {tx("Try again")}
            </Button>
          </div>
        )}
        {details && claim && (
          <>
            <div data-testid="claim-summary" className={styles.rescueIdentity}>
              <div className={styles.summaryPhoto}>
                <DonationPhoto
                  donation={details.donation}
                  fill
                  sizes="(max-width: 639px) 64px, 144px" thumbnail
                  className="object-cover"
                />
              </div>
              <div className={styles.summaryInfo}>
                <h2>{details.donation.title}</h2>
                <p>{details.donorOrganization} · {tx("{0} meals",details.donation.quantity.estimatedMeals)} · {details.donation.pickup.approximateArea}</p>
                {!expired && ["RESERVED","ASSIGNED"].includes(claim.status) && <p className="font-bold text-amber-800">{tx("Pickup by {0}",new Date(pickupDeadline(details.donation.safePickupDeadline, details.donation.pickup.windowEnd)).toLocaleTimeString(getUiLocale(), {hour:"numeric",minute:"2-digit"}))}</p>}
              </div>
              {session && (
                <MissionChat
                  key={`${session.id}:${claim.id}`}
                  userId={session.id}
                  claimId={claim.id}
                  title={details.donation.title}
                  closed={isMissionChatClosed(claim.status)}
                />
              )}
            </div>
            <ClaimJourney
              key={claim.id}
              details={details}
              pickupLabel={pickupLabel}
              deliveryLabel={deliveryLabel}
              status={tx(claim.selfPickup && ["ASSIGNED", "PICKED_UP"].includes(claim.status) ? "NGO self-pickup" : model.title)}
              stop={mapStop?.claimId === claimId ? mapStop.stop : undefined}
              onStop={showStop}
              action={
                <>
                  <PickupEstimate claim={claim}/>
                  {!expired && claim.status === "RESERVED" && <SelfPickupPanel key={claim.status} claim={claim} stale={busy || state.status==="error"} refresh={retry}/>}
                  {!expired && claim.selfPickup && ["ASSIGNED","PICKED_UP"].includes(claim.status) ?
                    <SelfPickupPanel key={claim.status} claim={claim} stale={busy || state.status==="error"} refresh={retry}/> :
                    model.action === "DELIVERY_CODE" ? (
                    <ClaimVerificationPanel claim={claim} />
                  ) : (
                    <RescueNextAction
                      key={`${claim.status}-${claim.routeStage}-${details.receiptRecorded}`}
                      model={model}
                      stale={state.status === "error"}
                    >
                      {model.action === "RECEIPT" && (
                        <ButtonLink href={ROUTES.ngo.confirmDelivery(claim.id)}>
                          {tx("Record delivery receipt")}
                        </ButtonLink>
                      )}
                      {model.action === "DISTRIBUTION" && (
                        <ButtonLink href={ROUTES.ngo.distribution(claim.id)}>
                          {tx("Record distribution")}
                        </ButtonLink>
                      )}
                      {model.action === "REPORT_ISSUE" && (
                        <ButtonLink href={ROUTES.ngo.reportIssue(claim.id)} variant="danger">
                          {tx("Report an issue / history")}
                        </ButtonLink>
                      )}
                      {details.volunteer?.phone &&
                        ["ASSIGNED", "PICKED_UP"].includes(claim.status) && (
                          <a
                            className={styles.jump}
                            href={`tel:${details.volunteer.phone}`}
                          >
                            {tx("Call volunteer")}
                          </a>
                        )}
                      {claim.status === "DISTRIBUTED" && (
                        <>
                          <ButtonLink href={ROUTES.ngo.distribution(claim.id)}>
                            {tx("View distribution report")}
                          </ButtonLink>
                          <ButtonLink href={ROUTES.ngo.impact} variant="outline">
                            {tx("View impact")}
                          </ButtonLink>
                          <a
                            className={styles.jump}
                            href={`/api/certificates/${encodeURIComponent(details.donation.id)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {tx("Download CSR Certificate (PDF)")}
                          </a>
                        </>
                      )}
                    </RescueNextAction>
                  )}
                  {actionError && (
                    <p role="alert" className={styles.notice} data-error="true">
                      {tx(actionError)}
                    </p>
                  )}
                  {actionMessage && (
                    <p role="status" className={styles.notice}>
                      {tx(actionMessage)}
                    </p>
                  )}
                </>
              }
              progress={
                <RescueProgress
                  journey
                  collapsibleSteps
                  scope="claim"
                  selfPickup={claim.selfPickup}
                  status={claim.status}
                  routeStage={claim.routeStage}
                  publishedAt={details.donation.publishedAt}
                  reservedAt={claim.reservedAt}
                  assignedAt={claim.assignedAt}
                  pickedUpAt={claim.pickedUpAt}
                  deliveredAt={claim.deliveredAt}
                  distributedAt={claim.distributedAt}
                  updatedAt={claim.updatedAt}
                  cancellationReason={details.donation.cancellationReason}
                  stale={state.status === "error"}
                  label="Claim progress"
                />
              }
            />
            <div className={styles.grid}>
              <div className={styles.column}>
                <div className={styles.contacts}>
                  <RescueContactCard
                    title="Pickup from donor"
                    onMap={isCoordinates(details.donation.pickup.exactAddress?.coordinates) ? () => showStop("pickup") : undefined}
                    name={details.donorOrganization}
                    address={
                      details.donation.pickup.sensitiveDetailsVisible
                        ? formatAddress(details.donation.pickup.exactAddress)
                        : details.donation.pickup.approximateArea
                    }
                    contact={details.donation.pickup.contact?.name}
                    phone={details.donation.pickup.contact?.phone}
                    note={details.donation.pickup.directions}
                  />
                  <RescueContactCard
                    title="Delivery destination"
                    onMap={isCoordinates(details.deliveryAddress?.coordinates) ? () => showStop("delivery") : undefined}
                    name={
                      details.receiverNgo?.name || session?.displayName || "NGO"
                    }
                    phone={details.receiverNgo?.contactPhone}
                    contact={details.receiverNgo?.contactName && details.receiverNgo.contactName !== details.receiverNgo.name
                      ? (language === "bn" ? "যোগাযোগ · " : "Contact · ") + details.receiverNgo.contactName : undefined}
                    address={
                      details.deliveryAddress
                        ? formatAddress(details.deliveryAddress)
                        : undefined
                    }
                  />
                </div>
              </div>
              <div className={styles.column}>
                <section className={styles.panel}>
                  <div className={styles.panelHeader}>
                    <h2>{tx("Rescue essentials")}</h2>
                  </div>
                  <div className={styles.panelBody}>
                    <dl className={styles.facts}>
                      <div>
                        <dt>{tx("Claim reference")}</dt>
                        <dd className="select-all break-all">{claim.id}</dd>
                      </div>
                      <div>
                        <dt>{tx("Estimated meals")}</dt>
                        <dd>
                          {details.donation.quantity.estimatedMeals.toLocaleString(
                            locale,
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt>{tx("Storage condition")}</dt>
                        <dd>
                          {tx(
                            STORAGE_CONDITION_LABELS[
                              details.donation.storageCondition
                            ],
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt>{tx("Collection closes")}</dt>
                        <dd>
                          {new Date(
                            Math.min(
                              Date.parse(details.donation.safePickupDeadline),
                              Date.parse(details.donation.pickup.windowEnd),
                            ),
                          ).toLocaleString(locale)}
                        </dd>
                      </div>
                    </dl>
                    {details.claim.foodRequestId && (
                      <ButtonLink
                        href={ROUTES.ngo.request(details.claim.foodRequestId)}
                        variant="outline"
                      >
                        {tx("View linked food request")}
                      </ButtonLink>
                    )}
                  </div>
                </section>
                {details.volunteer && (
                  <RescueContactCard
                    title="Assigned volunteer"
                    name={details.volunteer.displayName}
                    contact={tx(
                      details.volunteer.transportMethod
                        .toLowerCase()
                        .replaceAll("_", " "),
                    )}
                    phone={details.volunteer.phone}
                    note={tx(
                      "Arrival estimates require recent GPS sharing.",
                    )}
                  />
                )}
              </div>
            </div>
            <details className={styles.disclosure}>
              <summary>
                {tx("Issues & rescue history")}
                <ChevronDown size={17} />
              </summary>
              <div>
                <IncidentPanel claimId={claim.id} />
              </div>
            </details>
            <ClaimActionPanel
              claim={claim}
              busy={busy || state.status === "error"}
              onRelease={releaseClaim}
            />
          </>
        )}
      </div>
    </PortalShell>
  );
}
