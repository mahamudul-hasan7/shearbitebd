"use client";

import { deliveryTask } from "@/features/claims/types";
import { DonationPhoto } from "@/components/donation/donation-photo";
import { DemoBadge } from "@/components/ui/demo-badge";
import Link from "next/link";
import { ArrowRight, Clock3, MapPin, PackageCheck } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { RescueStageSummary } from "@/components/progress/rescue-stage-summary";
import {
  DashboardSectionHeading,
  DashboardWorkCard,
} from "@/components/dashboard/dashboard-ui";
import ui from "@/components/dashboard/dashboard.module.css";
import { ROUTES } from "@/lib/routes";
import type { NGOActiveClaim } from "./types";
import { claimNextStep } from "./dashboard-presentation";
import styles from "./ngo-dashboard.module.css";

export function ActiveClaimOverview({
  items,
  stale = false,
}: {
  items: NGOActiveClaim[];
  stale?: boolean;
}) {
  const tx = useUiText();
  const { language } = useLanguage();
  const locale = language === "bn" ? "bn-BD" : "en-BD";
  return (
    <section aria-labelledby="ngo-active-title" data-testid="ngo-active-work">
      <DashboardSectionHeading
        id="ngo-active-title"
        title="Your active rescues"
        count={items.length}
        href={ROUTES.ngo.claims}
      />
      {items.length === 0 ? (
        <div className={styles.noActive}>
          <PackageCheck size={25} aria-hidden="true" />
          <div>
            <h3>{tx("No active claims")}</h3>
            <p>{tx("Browse food posts to start your next collection.")}</p>
          </div>
        </div>
      ) : (
        <div className={styles.activeGrid}>
          {items.slice(0, 3).map(({ claim, donation }) => {
            const task = deliveryTask(claim.status, claim);
            const next = task === "RECEIPT"
              ? { label: "Record delivery receipt", description: "Record delivery receipt" }
              : claim.distributionBlocked
              ? { label: "View claim", description: language === "bn" ? "বিতরণ স্থগিত" : "Distribution blocked" }
              :
              claim.selfPickup &&
              ["ASSIGNED", "PICKED_UP"].includes(claim.status)
                ? {
                    label: "NGO self-pickup",
                    description: "NGO self-pickup confirmed",
                  }
                : claimNextStep(claim.status);
            const expected =
              claim.estimatedPickupAt &&
              ["RESERVED", "ASSIGNED"].includes(claim.status)
                ? new Date(claim.estimatedPickupAt)
                : undefined;
            return (
              <DashboardWorkCard
                className={styles.activeCard}
                data-claim-id={claim.id}
                data-status={claim.status}
                key={claim.id}
              >
                <div className={styles.phase}>
                  <span className="relative size-10 shrink-0 overflow-hidden rounded-lg">
                    <DonationPhoto
                      donation={donation}
                      hideSampleBadge
                      fill
                      sizes="40px"
                      className="object-cover"
                    />
                  </span>
                  {task === "RECEIPT" ? (language === "bn" ? "রসিদ বাকি" : "Receipt pending")
                    : claim.distributionBlocked ? (language === "bn" ? "বিতরণ স্থগিত" : "Distribution blocked")
                    : claim.status === "DELIVERED"
                    ? language === "bn"
                      ? "বিতরণের অপেক্ষায়"
                      : "Awaiting distribution"
                    : claim.status === "PICKED_UP"
                      ? language === "bn"
                        ? "পথে"
                        : "In transit"
                      : language === "bn"
                        ? "ক্লেইম হয়েছে"
                        : "Claimed"}
                </div>
                <h3>
                  {donation.title}
                  <DemoBadge show={donation.isDemo} />
                </h3>
                <p className={styles.area}>
                  <MapPin size={14} aria-hidden="true" />
                  {donation.pickup.approximateArea}
                </p>
                <div className={styles.stage}>
                  <RescueStageSummary
                    stale={stale}
                    input={{ ...claim, publishedAt: donation.publishedAt }}
                  />
                  <p className={styles.nextStep}>{tx(next.description)}</p>
                </div>
                {expected && Number.isFinite(expected.getTime()) && (
                  <p className={styles.pickupTime}>
                    <Clock3 size={14} aria-hidden="true" />
                    {tx(
                      "Expected pickup: {0}",
                      new Intl.DateTimeFormat(locale, {
                        timeZone: "Asia/Dhaka",
                        hour: "numeric",
                        minute: "2-digit",
                      }).format(expected),
                    )}
                  </p>
                )}
                <Link
                  href={ROUTES.ngo.claim(claim.id)}
                  className={ui.workAction}
                >
                  {tx(next.label)}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </DashboardWorkCard>
            );
          })}
        </div>
      )}
    </section>
  );
}
