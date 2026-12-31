"use client";
import "./workspace.css";
import { Capacity, Overview } from "./dashboard-overview";
import { ReviewQueue } from "@/components/dashboard/review-queue";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  Compass,
  Award,
  HandHeart,
  Link2,
  PackageSearch,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { PortalShell } from "@/components/layout/portal-shell";
import { ButtonLink } from "@/components/ui/button";
import {
  DashboardDisclosure,
  DashboardFeedback,
} from "@/components/dashboard/dashboard-ui";
import ui from "@/components/dashboard/dashboard.module.css";
import { Badge } from "@/components/ui/badge";
import { useMockAuth } from "@/features/auth/mock-auth";
import { CommunityAchievements } from "@/features/achievements/community-achievements";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { collectionTime } from "@/lib/pickup-deadline";
import { ROUTES } from "@/lib/routes";
import { claimService, toServiceError } from "@/services";
import { PendingTasks, ActiveClaimOverview } from "./active-claim-overview";
import { NGODashboardError, NGODashboardLoading } from "./ngo-dashboard-states";
import { NGOQuickActions } from "./ngo-quick-actions";
import { NGORecentActivity } from "./ngo-recent-activity";
import { RecommendedDonationCard } from "./recommended-donation-card";
import { NearbyFood } from "./nearby-food";
import { useNgoDashboard } from "./use-ngo-dashboard";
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
    session?.displayName || ngo?.organizationName || tx("NGO account");
  const verified = ngo?.verificationStatus === "VERIFIED";
  async function claimRecommended() {
    const donation = data?.recommendedDonation;
    if (
      !donation ||
      collectionTime(donation) <= Date.now() ||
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
  const bn = language === "bn";
  const stale = state.status === "error";
  const recommended = data?.recommendedDonation;
  const active = !!data?.activeClaims.length;
  const capacity = ngo && data && (
    <Capacity
      limit={ngo.capacityMealsPerDay}
      used={data.stats.mealsClaimedToday}
    />
  );
  const quickClaim = recommended && (
    <div
      className="quickClaim"
      data-testid="ngo-recommended-food"
      data-donation-id={recommended.id}
    >
      {verified ? (
        <button
          className="row more"
          type="button"
          onClick={() => void claimRecommended()}
          disabled={stale || !!claimingId || claimedId === recommended.id}
        >
          <HandHeart size={16} />
          {tx(
            claimingId
              ? "Claiming…"
              : claimedId === recommended.id
                ? "Claimed"
                : "Claim donation",
          )}
        </button>
      ) : (
        <Link href={ROUTES.ngo.verification} className="row more">
          {tx("View verification")}
        </Link>
      )}
      {claimError?.id === recommended.id && (
        <p role="alert">{tx(claimError.message)}</p>
      )}
    </div>
  );
  return (
    <PortalShell
      role="ngo"
      activeHref={ROUTES.ngo.dashboard}
      title={data ? tx("Welcome, {0}", name) : tx("NGO Dashboard")}
      headerClassName="sm:mb-5"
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
          id="ngo-workspace"
          key={ngo.id}
          className={styles.root}
          data-testid="ngo-dashboard"
        >
          {state.status === "error" && (
            <DashboardFeedback
              stale
              onRetry={retry}
              data-testid="ngo-dashboard-error"
            />
          )}
          <ReviewQueue
            items={data.heldClaims.map(({ claim, donation }) => ({
              id: claim.id,
              title: donation.title,
              isDemo: donation.isDemo,
              href: ROUTES.ngo.claim(claim.id),
            }))}
          />

          <PendingTasks items={data.activeClaims} />
          {active && (
            <div className="topgrid">
              <ActiveClaimOverview
                items={data.activeClaims}
                stale={stale}
                retry={retry}
              />
              {capacity}
            </div>
          )}
          <NearbyFood data={data} quickClaim={quickClaim} />
          {!active && capacity}
          {recommended &&
            !data.nearbyFood.some((food) => food.id === recommended.id) && (
              <section>
                <h2 className="mb-3 text-lg font-bold">
                  {bn ? "অন্য এলাকার খাবার" : "Other available food"}
                </h2>
                <RecommendedDonationCard
                  donation={recommended}
                  matchScore={0}
                  claiming={claimingId === recommended.id}
                  claimed={claimedId === recommended.id}
                  canClaim={verified}
                  disabled={state.status === "error"}
                  error={
                    claimError?.id === recommended.id
                      ? tx(claimError.message)
                      : undefined
                  }
                  onClaim={() => {
                    void claimRecommended();
                  }}
                />
              </section>
            )}
          <Overview data={data} />
          <div className="last">
            <DashboardDisclosure title="Rescue achievements" icon={Award}>
              <CommunityAchievements />
            </DashboardDisclosure>
            <NGORecentActivity activities={data.activities} />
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
          </div>
          <DashboardDisclosure title="Useful NGO links" icon={Link2}>
            <NGOQuickActions />
          </DashboardDisclosure>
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
