"use client";
import { useState } from "react";
import { DemoBadge } from "@/components/ui/demo-badge";
import Link from "next/link";
import { ArrowRight, Ban, FileText } from "lucide-react";
import { CancelDonationDialog } from "@/components/donation/cancel-donation-dialog";
import { canCancelDonation } from "@/features/donations/donation-management";
import { useMockAuth } from "@/features/auth/mock-auth";
import { donationService } from "@/services/donation.service";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { formatDonationQuantity } from "@/features/donations/donation-presentation";
import { DonationPhoto } from "@/components/donation/donation-photo";
import { RescueClock } from "@/components/donor/rescue-clock";
import { RescueStageSummary } from "@/components/progress/rescue-stage-summary";
import { rescueNextStep } from "@/lib/rescue-next-step";
import { DashboardWorkCard } from "@/components/dashboard/dashboard-ui";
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
  const { session } = useMockAuth();
  const [cancelTarget, setCancelTarget] = useState<DonationView>();
  const status: string = donation.status;
  const claim = donation.latestClaim?.status === status ? donation.latestClaim : undefined;
  const next = rescueNextStep({ role: "donor", status });
  const pickupHandover = next.action === "PICKUP_CODE";
  const allowQuickCancel = Boolean(onCancelled && canCancelDonation(donation.status));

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
      <DashboardWorkCard
        data-testid="donor-active-donation"
        data-donation-id={donation.id}
        data-status={donation.status}
      >
        <div className={styles.activeTop}>
          <div className={styles.activePhoto}>
            <DonationPhoto
              donation={donation}
              hideSampleBadge
              fill
              sizes="(min-width:768px) 112px, 80px"
              className="object-cover"
            />
          </div>
          <div className={styles.activeCopy}>
            <h3>{donation.title}<DemoBadge show={donation.isDemo} /></h3>
            <p>
              {formatDonationQuantity(donation)} · {donation.pickup.approximateArea}
            </p>
          </div>
        </div>
        <div className={styles.activeDeadline}>
          <RescueStageSummary stale={stale} input={{
            status: donation.status,
            routeStage: claim?.routeStage,
            publishedAt: donation.publishedAt,
            reservedAt: claim?.reservedAt,
            assignedAt: claim?.assignedAt,
            pickedUpAt: claim?.pickedUpAt,
            deliveredAt: claim?.deliveredAt,
          }} />
          <p className={styles.nextStep}>{tx(pickupHandover ? "Show the pickup QR or code to the rider when handing over the food." : next.description)}</p>
          {pickupStatuses.has(donation.status) && <RescueClock deadline={donation.safePickupDeadline} status={donation.status} compact />}
        </div>
        <div className={styles.activeActions} data-has-cancel={allowQuickCancel ? "true" : undefined}>
          <Link
            href={ROUTES.donor.donation(donation.id)}
            className={ui.workAction}
            data-secondary="true"
          >
            <FileText size={15} aria-hidden="true" />
            {tx("Post details")}
          </Link>
          <Link
            href={ROUTES.donor.donationTracking(donation.id)}
            className={ui.workAction}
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
      </DashboardWorkCard>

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
