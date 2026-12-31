"use client";
import { pickupDeadline } from "@/lib/pickup-deadline";
import { PickupEstimate } from "@/features/claims/self-pickup-panel";
import { StatusBadge } from "@/components/ui/status-badge";
import { useState } from "react";
import { DemoBadge } from "@/components/ui/demo-badge";
import Link from "next/link";
import { ArrowRight, Ban, FileText } from "lucide-react";
import { CancelDonationDialog } from "@/components/donation/cancel-donation-dialog";
import { canCancelDonation } from "@/features/donations/donation-management";
import { useMockAuth } from "@/features/auth/mock-auth";
import { donationService } from "@/services/donation.service";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { formatDonationQuantity } from "@/features/donations/donation-presentation";
import { DonationPhoto } from "@/components/donation/donation-photo";
import { RescueClock } from "@/components/donor/rescue-clock";
import { RescueStageSummary } from "@/components/progress/rescue-stage-summary";
import { rescueNextStep } from "@/lib/rescue-next-step";
import ui from "@/components/dashboard/dashboard.module.css";
import { DonationStatus } from "@/lib/constants/statuses";
import { ROUTES } from "@/lib/routes";
import type { DonationView } from "@/types/domain";
import styles from "./donor-mobile.module.css";

const pickupStatuses = new Set<DonationStatus>([
  DonationStatus.PUBLISHED,
  DonationStatus.AVAILABLE,
  DonationStatus.RESERVED,
  DonationStatus.ASSIGNED,
]);

export function ActiveDonationCard({
  donation,
  stale = false,
  onCancelled,
}: {
  donation: DonationView;
  stale?: boolean;
  onCancelled?: (donation: DonationView) => void;
}) {
  const tx = useUiText();
  const bn = useLanguage().language === "bn";
  const { session } = useMockAuth();
  const [cancelTarget, setCancelTarget] = useState<DonationView>();
  const status: string = donation.status;
  const claim =
    donation.latestClaim?.status === status ? donation.latestClaim : undefined;
  const next = rescueNextStep({ role: "donor", status });
  const searching =
    status === DonationStatus.AVAILABLE || status === DonationStatus.PUBLISHED;
  const pickupHandover = next.action === "PICKUP_CODE";
  function nextStepText() {
    if (status === "PICKED_UP") {
      return claim?.selfPickup
        ? "The NGO has collected the food."
        : "The rider has collected this food. Follow the delivery progress.";
    }
    if (pickupHandover) {
      return claim?.selfPickup
        ? "NGO self-pickup confirmed"
        : "Show the pickup QR or code to the rider when handing over the food.";
    }
    return next.description;
  }
  const allowQuickCancel = Boolean(
    onCancelled && canCancelDonation(donation.status),
  );

  async function confirmCancel(target: DonationView, reason: string) {
    await donationService.cancel(target.id, reason, {
      userId: session?.id,
      donorProfileId: session?.donorProfileId,
      role: session?.role,
    });
    onCancelled?.(target);
  }

  return (
    <>
      <article
        className={styles.featureCard}
        data-testid="donor-active-donation"
        data-donation-id={donation.id}
        data-status={donation.status}
      >
        <div className={styles.activePhoto}>
          <DonationPhoto
            donation={donation}
            fill
            sizes="(min-width:1024px) 48vw, 94vw"
            className="object-cover"
          />
          <span className="absolute top-3 left-3 rounded-full bg-white/95 shadow-sm">
            <StatusBadge status={donation.status} />
          </span>
        </div>
        <div className={styles.activeTop}>
          <div className={styles.activeCopy}>
            <h3>
              {donation.title}
              <DemoBadge show={donation.isDemo} />
            </h3>
            <p>
              {formatDonationQuantity(donation)} ·{" "}
              {donation.pickup.approximateArea}
            </p>
          </div>
          {pickupStatuses.has(donation.status) && (
            <RescueClock
              deadline={pickupDeadline(
                donation.safePickupDeadline,
                donation.pickup.windowEnd,
              )}
              status={donation.status}
              compact
            />
          )}
        </div>
        <PickupEstimate claim={claim} />
        <div className={styles.activeDeadline}>
          <RescueStageSummary
            stale={stale}
            input={{
              status: donation.status,
              selfPickup: claim?.selfPickup,
              routeStage: claim?.routeStage,
              publishedAt: donation.publishedAt,
              reservedAt: claim?.reservedAt,
              assignedAt: claim?.assignedAt,
              pickedUpAt: claim?.pickedUpAt,
              deliveredAt: claim?.deliveredAt,
            }}
          />
          <p className={styles.nextStep}>{tx(nextStepText())}</p>
        </div>
        <div
          className={styles.activeActions}
          data-has-cancel={allowQuickCancel ? "true" : undefined}
        >
          <Link
            href={ROUTES.donor.donation(donation.id)}
            className={ui.workAction}
            data-secondary="true"
          >
            <FileText size={15} aria-hidden="true" />
            {searching
              ? bn
                ? "এনজিও অনুসন্ধান"
                : "View NGO search"
              : tx("Post details")}
          </Link>
          <Link
            href={ROUTES.donor.donationTracking(donation.id)}
            className={ui.workAction}
            data-primary="true"
          >
            {tx(pickupHandover ? "Open pickup handover" : "Track progress")}
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
          {allowQuickCancel && (
            <button
              type="button"
              onClick={() => setCancelTarget(donation)}
              data-testid="donor-active-cancel"
              className={styles.cancelAction}
            >
              <Ban size={15} aria-hidden="true" />
              {tx("Cancel post")}
            </button>
          )}
        </div>
      </article>

      {cancelTarget && (
        <CancelDonationDialog
          open
          donationTitle={cancelTarget.title}
          onClose={() => setCancelTarget(undefined)}
          onConfirm={(reason) => confirmCancel(cancelTarget, reason)}
        />
      )}
    </>
  );
}
