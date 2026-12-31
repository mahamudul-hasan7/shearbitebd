"use client";
import { deliveryTask } from "@/features/claims/types";
import { ReviewQueue } from "@/components/dashboard/review-queue";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  Compass,
  MapPin,
  PackageSearch,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { PortalShell } from "@/components/layout/portal-shell";
import { ButtonLink } from "@/components/ui/button";
import {
  DashboardDisclosure,
  DashboardFeedback,
  DashboardMetric,
  DashboardMetrics,
  DashboardSectionHeading,
} from "@/components/dashboard/dashboard-ui";
import ui from "@/components/dashboard/dashboard.module.css";
import { Badge } from "@/components/ui/badge";
import { useMockAuth } from "@/features/auth/mock-auth";
import { CommunityAchievements } from "@/features/achievements/community-achievements";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { ROUTES } from "@/lib/routes";
import { claimService, toServiceError } from "@/services";
import { ActiveClaimOverview } from "./active-claim-overview";
import {
  NGODashboardError,
  NGODashboardLoading,
  NoRecommendedDonation,
} from "./ngo-dashboard-states";
import { NGOQuickActions } from "./ngo-quick-actions";
import { NGORecentActivity } from "./ngo-recent-activity";
import { RecommendedDonationCard } from "./recommended-donation-card";
import { NearbyFood } from "./nearby-food";
import { useNgoDashboard } from "./use-ngo-dashboard";
import { NEARBY_RADIUS_KM } from "./dashboard-presentation";
import {
  FoodBoxIcon,
  PeopleGreetingIcon,
  ServingMealIcon,
  WorkChecklistIcon,
} from "@/components/motion/live-icon";
import styles from "./ngo-dashboard.module.css";

export function NGODashboard() {
  const tx = useUiText();
  const { language } = useLanguage();
  const locale = language === "bn" ? "bn-BD" : "en-BD";
  const number = (value: number) => value.toLocaleString(locale);
  const { session } = useMockAuth();
  const { state, retry } = useNgoDashboard();
  const [claimingId, setClaimingId] = useState<string>();
  const [claimedId, setClaimedId] = useState<string>();
  const [claimError, setClaimError] = useState<{
    id: string;
    message: string;
  }>();
  const claimLock = useRef(false);
  const data = state.data;
  const ngo = data?.profile.ngoProfile;
  const name =
    ngo?.organizationName || session?.displayName || tx("NGO account");
  const verified = ngo?.verificationStatus === "VERIFIED";
  async function claimRecommended() {
    const donation = data?.recommendedDonation;
    if (
      !donation ||
      !ngo ||
      !verified ||
      state.status === "error" ||
      claimLock.current
    )
      return;
    claimLock.current = true;
    setClaimingId(donation.id);
    setClaimError(undefined);
    try {
      await claimService.create(
        { donationId: donation.id, ngoProfileId: ngo.id, matchScore: 0 },
        {},
      );
      setClaimedId(donation.id);
      retry();
    } catch (error) {
      setClaimError({
        id: donation.id,
        message: toServiceError(error).message,
      });
    } finally {
      claimLock.current = false;
      setClaimingId(undefined);
    }
  }
  const nearbyHelper = data
    ? !data.stats.hasLocation
      ? tx("Add a map pin to your saved NGO address.")
      : data.stats.unmappedDonations > 0
        ? tx(
            "{0} available posts have no location pin.",
            number(data.stats.unmappedDonations),
          )
        : tx(
            "Approximate straight-line distance within {0} km.",
            number(NEARBY_RADIUS_KM),
          )
    : "";

  return (
    <PortalShell
      role="ngo"
      activeHref={ROUTES.ngo.dashboard}
      title={data ? tx("Welcome, {0}", name) : tx("NGO Dashboard")}
      description={tx(
        "Manage food collection, receipt and distribution from here.",
      )}
      compactHeader
      titleClassName={ui.pageTitle}
      profileName={name}
      profileDescription={tx(verified ? "Verified NGO" : "Approval pending")}
      avatarInitials={
        name
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((part) => part[0]?.toUpperCase())
          .join("") || "NG"
      }
      notificationHref={ROUTES.ngo.notifications}
      actionsClassName={ui.desktopActions}
      actions={
        <div className={ui.headerActions}>
          <ButtonLink
            href={ROUTES.ngo.discover}
            leftIcon={<PackageSearch size={17} />}
            className={ui.primaryAction}
          >
            {tx("Browse Food")}
          </ButtonLink>
          <ButtonLink
            href={ROUTES.ngo.newRequest}
            variant="outline"
            leftIcon={<Plus size={17} />}
            className={ui.secondaryAction}
          >
            {tx("Create Request")}
          </ButtonLink>
        </div>
      }
    >
      {!data && state.status === "loading" && <NGODashboardLoading />}
      {!data && state.status === "error" && (
        <NGODashboardError message={tx(state.error.message)} onRetry={retry} />
      )}
      {data && ngo && (
        <div
          className={`${ui.stack} ${styles.root}`}
          data-testid="ngo-dashboard"
        >
          {state.status === "error" && (
            <DashboardFeedback
              stale
              onRetry={retry}
              data-testid="ngo-dashboard-error"
            />
          )}
          <ReviewQueue items={data.heldClaims.map(({ claim, donation }) => ({
            id: claim.id, title: donation.title, isDemo: donation.isDemo, href: ROUTES.ngo.claim(claim.id),
          }))} />
          {data.activeClaims.length > 0 && (
            <nav className="flex flex-wrap gap-2" aria-label={language === "bn" ? "এখনকার কাজ" : "Pending tasks"}>
              {[
                ["RECEIPT", "Confirm receipt", "প্রাপ্তি নিশ্চিত করুন"],
                ["DISTRIBUTION", "Record distribution", "বিতরণ লিখুন"],
                ["RESERVED", "Awaiting pickup assignment", "সংগ্রহের অপেক্ষায়"],
              ].map(([status, en, bn]) => {
                const count = data.activeClaims.filter(({claim}) => claim.status === status || deliveryTask(claim.status, claim) === status).length;
                return count > 0 && <Link key={status} href={ROUTES.ngo.claims + "?task=" + status}
                  className="liquid-glass-pill inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-50">
                  {language === "bn" ? bn : en} <b>{count.toLocaleString(locale)} →</b>
                </Link>;
              })}
            </nav>
          )}
          <NearbyFood foods={data.nearbyFood}/>
          {data.activeClaims.length > 0 && <ActiveClaimOverview items={data.activeClaims} stale={state.status === "error"} />}
          <section
            aria-labelledby="ngo-stats-title"
            data-testid="ngo-stats-section"
          >
            <DashboardSectionHeading
              id="ngo-stats-title"
              title="Your collection and distribution overview"
            />
            <DashboardMetrics data-testid="ngo-stats">
              <DashboardMetric
                data-stat="nearby"
                label={tx("Nearby available food")}
                value={
                  data.stats.availableNearby === null
                    ? "—"
                    : number(data.stats.availableNearby)
                }
                icon={FoodBoxIcon}
                helper={nearbyHelper}
              />
              <DashboardMetric
                data-stat="active"
                label={tx("Active NGO work")}
                value={number(data.stats.activeClaims)}
                icon={WorkChecklistIcon}
                tone="info"
                badge={tx("Current")}
                helper={tx("Collections awaiting a next step.")}
              />
              <DashboardMetric
                data-stat="meals"
                label={tx("Meals distributed")}
                value={number(data.stats.mealsDistributed)}
                icon={ServingMealIcon}
                tone="brand"
                badge={tx("All time")}
                helper={tx("From saved distribution records.")}
              />
              <DashboardMetric
                data-stat="people"
                label={tx("People served")}
                value={number(data.stats.beneficiariesServed)}
                icon={PeopleGreetingIcon}
                tone="success"
                badge={tx("All time")}
                helper={tx(
                  "Total recorded recipients, including repeat visits.",
                )}
              />
            </DashboardMetrics>
            {!data.stats.hasLocation && (
              <div
                className={styles.locationNotice}
                data-testid="ngo-location-needed"
              >
                <MapPin size={20} aria-hidden="true" />
                <p>{tx("Set your saved NGO location to check nearby food.")}</p>
                <Link href={ROUTES.ngo.addresses}>{tx("Set location")}</Link>
              </div>
            )}
          </section>

          {data.activeClaims.length === 0 && !data.heldClaims.length && <ActiveClaimOverview items={data.activeClaims} />}

          <div className={styles.lowerGrid}>
            <section aria-labelledby="recommended-heading">
              <DashboardSectionHeading
                id="recommended-heading"
                title="Food you can collect"
                description="Matching food categories, ordered by the earliest pickup deadline."
              />
              {data.recommendedDonation ? (
                <RecommendedDonationCard
                  donation={data.recommendedDonation}
                  matchScore={0}
                  claiming={claimingId === data.recommendedDonation.id}
                  claimed={claimedId === data.recommendedDonation.id}
                  canClaim={verified}
                  disabled={state.status === "error"}
                  error={
                    claimError?.id === data.recommendedDonation.id
                      ? tx(claimError.message)
                      : undefined
                  }
                  onClaim={() => {
                    void claimRecommended();
                  }}
                />
              ) : (
                <NoRecommendedDonation />
              )}
            </section>
            <NGOQuickActions />
          </div>

          <CommunityAchievements />

          <DashboardDisclosure
            title="NGO account details"
            icon={ShieldCheck}
            aside={
              <Badge tone={verified ? "success" : "warning"}>
                {tx(verified ? "Verified" : "Approval pending")}
              </Badge>
            }
          >
            <div className={styles.accountBody}>
              <h3>{ngo.organizationName}</h3>
              <dl>
                <div>
                  <dt>{tx("Registration number")}</dt>
                  <dd>{ngo.registrationNumber || tx("Not provided")}</dd>
                </div>
                <div>
                  <dt>{tx("Service areas")}</dt>
                  <dd>{ngo.serviceAreas.join(", ") || tx("Not provided")}</dd>
                </div>
                <div>
                  <dt>{tx("Declared daily capacity")}</dt>
                  <dd data-testid="ngo-capacity">
                    {tx("{0} meals per day", number(ngo.capacityMealsPerDay))}
                  </dd>
                </div>
              </dl>
              <Link href={ROUTES.ngo.verification}>
                {tx("View NGO profile and verification")}
              </Link>
            </div>
          </DashboardDisclosure>
          <NGORecentActivity activities={data.activities} />
          <DashboardDisclosure title="Before collecting food" icon={Compass}>
            <p className={styles.safetyNote}>
              {tx(
                "Review the donor's preparation, storage, allergen and pickup details. Check the food before accepting it; the app does not test food quality or temperature.",
              )}
            </p>
          </DashboardDisclosure>
        </div>
      )}
    </PortalShell>
  );
}
