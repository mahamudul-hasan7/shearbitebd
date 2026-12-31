"use client";
import { ReviewQueue } from "@/components/dashboard/review-queue";

import { DemoBadge } from "@/components/ui/demo-badge";
import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  AlarmClock,
  Award,
  HandHeart,
  History,
  Plus,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { ActiveDonationCard } from "@/components/donor/active-donation-card";
import { DonorFirstDonation } from "@/components/donor/donor-first-donation";
import { CommunityAchievements } from "@/features/achievements/community-achievements";
import {
  DonorDashboardError,
  DonorDashboardLoading,
} from "@/components/donor/donor-dashboard-states";
import { DonorImpactGrid } from "@/components/donor/donor-impact-grid";
import { DonorImpactSummaryCard } from "@/components/donor/donor-impact-summary-card";
import { RecentActivityCard } from "@/components/donor/recent-activity-card";
import { SupportedNgosCard } from "@/components/donor/supported-ngos-card";
import { DonationPhoto } from "@/components/donation/donation-photo";
import { formatDonationQuantity } from "@/features/donations/donation-presentation";
import { PortalShell } from "@/components/layout/portal-shell";
import { ButtonLink } from "@/components/ui/button";
import {
  DashboardDisclosure,
  DashboardFeedback,
  DashboardSectionHeading,
} from "@/components/dashboard/dashboard-ui";
import ui from "@/components/dashboard/dashboard.module.css";
import { StatusBadge } from "@/components/ui/status-badge";
import { useDonorDashboard } from "@/features/donor-dashboard/use-donor-dashboard";
import { useMockAuth } from "@/features/auth/mock-auth";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { DonationStatus } from "@/lib/constants/statuses";
import { urgentPickup } from "./active-donation";
import { useClock } from "@/lib/hooks/use-clock";
import type { DonationView } from "@/types/domain";
import { ROUTES } from "@/lib/routes";
import styles from "@/components/donor/donor-mobile.module.css";

function PickupNotice({ post }: { post: DonationView }) {
  const now = useClock();
  const bn = useLanguage().language === "bn";
  const deadline = now && urgentPickup(post, now);
  if (!deadline || !now) return null;
  const minutes = Math.ceil((deadline - now) / 60000).toLocaleString(
    bn ? "bn-BD" : "en-BD",
  );
  const searching =
    post.status === DonationStatus.AVAILABLE ||
    post.status === DonationStatus.PUBLISHED;
  const waiting =
    post.status === DonationStatus.RESERVED && !post.latestClaim?.selfPickup;
  const message = searching
    ? bn
      ? "এখনো কোনো এনজিও ক্লেইম করেনি।"
      : "Waiting for an NGO to claim this post."
    : waiting
      ? bn
        ? "রাইডারের অপেক্ষায়।"
        : "Waiting for a rider."
      : bn
        ? "সংগ্রহের সময় হস্তান্তর কোড দেখান।"
        : "Show the handover code at pickup.";
  return (
    <Link
      className={styles.pickupAlert}
      href={
        searching
          ? ROUTES.donor.donation(post.id)
          : ROUTES.donor.donationTracking(post.id)
      }
    >
      <AlarmClock aria-hidden />
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <strong>
          {bn
            ? `সংগ্রহের আর ${minutes} মিনিট বাকি`
            : `Pickup deadline in ${minutes} min or less`}
        </strong>
        <p>
          {post.title} · {message}
        </p>
      </div>
      <b className="hidden sm:block">
        {searching
          ? bn
            ? "এনজিও অনুসন্ধান দেখুন"
            : "View NGO search"
          : bn
            ? "অবস্থা দেখুন"
            : "View status"}
      </b>
      <ArrowRight size={18} aria-hidden />
    </Link>
  );
}

export function DonorDashboard() {
  const tx = useUiText();
  const { language } = useLanguage();
  const bn = language === "bn";
  const number = (value: number) =>
    value.toLocaleString(language === "bn" ? "bn-BD" : "en-BD");
  const { session } = useMockAuth();
  const { state, retry } = useDonorDashboard();
  const data = state.data;
  const [activeTab, setActiveTab] = useState<
    "recent" | "distributed" | "expired"
  >("recent");
  const [selection, setSelection] = useState<{
    id: string;
    head: string;
  } | null>(null);
  const [cancelledTitle, setCancelledTitle] = useState<string | null>(null);
  const selectedActive =
    data && selection && selection.head === data.activeDonation?.id
      ? (data.activeDonations.find((item) => item.id === selection.id) ??
        data.activeDonation)
      : data?.activeDonation;
  const donorName =
    session?.displayName || data?.profile.name || tx("Food donor");
  const donorInitials =
    donorName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "FD";
  const completed =
    data?.donations.filter(
      (donation) => donation.status === DonationStatus.DISTRIBUTED,
    ) ?? [];
  const held =
    data?.donations.filter((post) => post.status === DonationStatus.DISPUTED) ??
    [];
  const latestDistribution = completed.toSorted(
    (a, b) =>
      Date.parse(b.latestClaim?.distributedAt ?? b.updatedAt) -
      Date.parse(a.latestClaim?.distributedAt ?? a.updatedAt),
  )[0];
  const record = latestDistribution?.latestClaim?.id
    ? data?.impactRecords.find(
        (r) => r.claimId === latestDistribution.latestClaim?.id,
      )
    : undefined;
  const expired =
    data?.donations.filter((d) => d.status === DonationStatus.EXPIRED) ?? [];
  const listings = (
    activeTab === "recent"
      ? (data?.donations ?? [])
      : activeTab === "expired"
        ? expired
        : completed
  ).slice(0, 3);
  const hasDonations = Boolean(data?.donations.length);
  const introduction = [
    {
      title: "Post your food",
      detail: "Add the food details and pickup address.",
    },
    {
      title: "An NGO claims it",
      detail: "The NGO and rider coordinate collection.",
    },
    {
      title: "Follow the progress",
      detail: "See pickup, delivery and distribution updates here.",
    },
  ];

  return (
    <PortalShell
      role="donor"
      activeHref={ROUTES.donor.dashboard}
      compactHeader
      titleClassName={ui.pageTitle}
      title={tx("Welcome, {0}", donorName)}
      description={
        !hasDonations
          ? tx("Your food donations, all in one place.")
          : data?.activeDonations.length
            ? bn
              ? `${number(data.activeDonations.length)}টি রেসকিউ চলছে`
              : `Active rescues: ${number(data.activeDonations.length)}`
            : tx("No active rescues at the moment.")
      }
      profileName={donorName}
      profileDescription={data?.profile.description || tx("Donor account")}
      avatarInitials={donorInitials}
      notificationHref={ROUTES.donor.notifications}
      unreadNotifications={data?.unreadNotifications}
      actionsClassName={ui.desktopActions}
      actions={
        <div className={ui.headerActions}>
          <ButtonLink
            href={ROUTES.donor.newDonation}
            leftIcon={<Plus size={18} />}
            className={ui.primaryAction}
            data-testid="donor-post-action"
          >
            {tx("Post extra food")}
          </ButtonLink>
        </div>
      }
    >
      {state.status === "loading" && !data && <DonorDashboardLoading />}
      {state.status === "error" &&
        (!data ? (
          <DonorDashboardError
            message={tx(state.error.message)}
            onRetry={retry}
          />
        ) : (
          <DashboardFeedback
            stale
            onRetry={retry}
            data-testid="donor-dashboard-error"
          />
        ))}
      {data && (
        <div
          className={`${ui.stack} ${styles.dashboard}`}
          data-testid="donor-mobile-dashboard"
        >
          {cancelledTitle && (
            <Alert
              tone="warning"
              title={tx("Post cancelled: {0}", cancelledTitle)}
              description={tx(
                "Active rescue list cleared. Remaining posts stay updated below.",
              )}
            />
          )}

          <ReviewQueue
            items={held.map((post) => ({
              id: post.id,
              title: post.title,
              isDemo: post.isDemo,
              href: ROUTES.donor.donation(post.id),
            }))}
          />

          {data.activeDonation && state.status !== "error" && (
            <PickupNotice post={data.activeDonation} />
          )}
          <div className={selectedActive ? styles.spotlight : "grid gap-4"}>
            {selectedActive &&
              data.activeDonation &&
              (() => {
                const totalActive = data.activeDonations.length;
                const activeIndex = Math.max(
                  0,
                  data.activeDonations.findIndex(
                    (item) => item.id === selectedActive.id,
                  ),
                );
                const stepActive = (delta: number) => {
                  const nextIndex =
                    (activeIndex + delta + totalActive) % totalActive;
                  const next = data.activeDonations[nextIndex];
                  if (next && data.activeDonation)
                    setSelection({ id: next.id, head: data.activeDonation.id });
                };
                return (
                  <section
                    className={styles.featurePanel}
                    aria-labelledby="donor-active-heading"
                  >
                    <DashboardSectionHeading
                      id="donor-active-heading"
                      title="Your active rescue"
                      count={totalActive}
                      linkLabel="View status"
                      href={ROUTES.donor.donationTracking(selectedActive.id)}
                      controls={
                        totalActive > 1 ? (
                          <div
                            className={styles.activePager}
                            data-testid="donor-active-switcher"
                          >
                            <button
                              type="button"
                              aria-label={tx("Previous active post")}
                              onClick={() => stepActive(-1)}
                              className={styles.activePagerButton}
                            >
                              <ChevronLeft size={16} aria-hidden="true" />
                            </button>
                            <span className={styles.activePagerCount}>
                              {number(activeIndex + 1)} / {number(totalActive)}
                            </span>
                            <button
                              type="button"
                              aria-label={tx("Next active post")}
                              onClick={() => stepActive(1)}
                              className={styles.activePagerButton}
                            >
                              <ChevronRight size={16} aria-hidden="true" />
                            </button>
                          </div>
                        ) : undefined
                      }
                    />
                    <ActiveDonationCard
                      donation={selectedActive}
                      stale={state.status === "error"}
                      onCancelled={(cancelled) => {
                        setCancelledTitle(cancelled.title);
                        setSelection((current) =>
                          current?.id === cancelled.id ? null : current,
                        );
                        retry();
                      }}
                    />
                  </section>
                );
              })()}

            {!data.activeDonation && !held.length && latestDistribution && (
              <section
                data-testid="donor-latest-distribution"
                className={styles.finished}
              >
                <div className={styles.finishedPhoto}>
                  <DonationPhoto
                    donation={latestDistribution}
                    fill
                    sizes="(min-width: 768px) 32vw, 95vw"
                    className="object-cover"
                  />
                </div>
                <div className="grid min-w-0 gap-2 [overflow-wrap:anywhere]">
                  <p className="text-sm font-semibold text-emerald-800">
                    {tx("Latest completed distribution")}
                    <DemoBadge show={latestDistribution.isDemo} />
                  </p>
                  <h2 className="text-xl font-bold text-emerald-900 sm:text-2xl">
                    {record?.beneficiariesServed
                      ? bn
                        ? `আপনার খাবার ${number(record.beneficiariesServed)} জনের কাছে পৌঁছেছে`
                        : `Your food reached ${number(record.beneficiariesServed)} people`
                      : tx("Distributed")}
                  </h2>
                  <p>
                    {latestDistribution.title} ·{" "}
                    {latestDistribution.pickup.approximateArea}
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <Link
                      href={ROUTES.donor.donationTracking(
                        latestDistribution.id,
                      )}
                      className={ui.workAction}
                    >
                      {tx("View distribution report")}{" "}
                      <ArrowRight size={15} aria-hidden />
                    </Link>
                    <Link
                      className={styles.repeatLink}
                      href={
                        ROUTES.donor.newDonation +
                        "?repeat=" +
                        encodeURIComponent(latestDistribution.id)
                      }
                    >
                      {tx("Donate again")} <Plus size={15} />
                    </Link>
                  </div>
                </div>
              </section>
            )}

            {hasDonations && (
              <section
                className={styles.impactPanel}
                aria-label={tx("Your contribution")}
                data-testid="donor-contribution"
              >
                <DonorImpactGrid stats={data.stats} />
              </section>
            )}
          </div>

          {hasDonations ? (
            <>
              <div className={styles.postsAndImpact}>
                <section
                  className={styles.listSection}
                  aria-labelledby="donor-posts-heading"
                >
                  <DashboardSectionHeading
                    id="donor-posts-heading"
                    title="Your donations"
                    href={ROUTES.donor.donations}
                  />
                  <div
                    className={styles.filters}
                    role="group"
                    aria-label={tx("Donation list filters")}
                  >
                    <button
                      type="button"
                      aria-pressed={activeTab === "recent"}
                      onClick={() => setActiveTab("recent")}
                    >
                      {tx("Recent posts")}
                      <span>{number(data.donations.length)}</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={activeTab === "distributed"}
                      onClick={() => setActiveTab("distributed")}
                    >
                      {tx("Distributed")}
                      <span>{number(completed.length)}</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={activeTab === "expired"}
                      onClick={() => setActiveTab("expired")}
                    >
                      {tx("Expired")}
                      <span>{number(expired.length)}</span>
                    </button>
                  </div>
                  {listings.length ? (
                    <ul key={activeTab} className={styles.postGrid}>
                      {listings.map((donation) => {
                        return (
                          <li key={donation.id}>
                            <Link
                              href={ROUTES.donor.donation(donation.id)}
                              className={styles.listRow}
                            >
                              <span className={styles.listPhoto}>
                                <DonationPhoto
                                  donation={donation}
                                  fill
                                  sizes="(min-width: 640px) 30vw, (min-width: 500px) 32vw, 150px"
                                  className="object-cover"
                                />
                              </span>
                              <span className={styles.listCopy}>
                                <strong>
                                  {donation.title}
                                  <DemoBadge show={donation.isDemo} />
                                </strong>
                                <span>
                                  {formatDonationQuantity(donation)} ·{" "}
                                  {donation.pickup.approximateArea}
                                </span>
                                <span className="flex flex-wrap items-center gap-2 pt-0.5">
                                  <StatusBadge status={donation.status} />
                                </span>
                              </span>
                              <ArrowRight
                                className={styles.rowArrow}
                                size={17}
                                aria-hidden="true"
                              />
                            </Link>
                            <Link
                              className={styles.repeatLink}
                              href={
                                ROUTES.donor.newDonation +
                                "?repeat=" +
                                encodeURIComponent(donation.id)
                              }
                            >
                              {tx("Donate again")} <ArrowRight size={14} />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div className={styles.empty}>
                      <HandHeart size={28} aria-hidden="true" />
                      {activeTab === "expired" ? (
                        <p>
                          {bn
                            ? "মেয়াদ শেষ হয়েছে এমন কোনো পোস্ট নেই।"
                            : "No expired posts."}
                        </p>
                      ) : (
                        <>
                          <p>
                            {tx(
                              activeTab === "recent"
                                ? "Your first food post starts here."
                                : "Your completed distributions will appear here.",
                            )}
                          </p>
                          <span>
                            {tx(
                              activeTab === "recent"
                                ? "Use Post extra food above when you are ready."
                                : "Meals count after the NGO records distribution.",
                            )}
                          </span>
                        </>
                      )}
                    </div>
                  )}
                </section>
              </div>
              <div
                className={
                  data.supportedNgos.length > 0
                    ? "grid gap-6 lg:grid-cols-2 lg:items-start"
                    : "grid gap-6"
                }
              >
                <div className={styles.contributionColumn}>
                  <CommunityAchievements compact />
                  <DashboardDisclosure
                    title="Impact & CSR summary"
                    icon={Award}
                    data-testid="donor-impact-details"
                  >
                    <DonorImpactSummaryCard
                      stats={data.stats}
                      records={data.impactRecords}
                      categoryBreakdown={data.categoryBreakdown}
                    />
                  </DashboardDisclosure>
                </div>
                {data.supportedNgos.length > 0 && (
                  <SupportedNgosCard ngos={data.supportedNgos} />
                )}
              </div>
            </>
          ) : (
            <div className="grid gap-6">
              <DonorFirstDonation setup={data.setup} />
              <CommunityAchievements />
            </div>
          )}

          <div
            className={
              hasDonations
                ? "grid gap-4 lg:grid-cols-2 lg:items-start"
                : "grid gap-4"
            }
          >
            {hasDonations && (
              <DashboardDisclosure
                title="Recent activity"
                icon={History}
                data-testid="donor-activity"
              >
                <RecentActivityCard activities={data.activities} />
              </DashboardDisclosure>
            )}
            <DashboardDisclosure
              title="How does it work?"
              icon={CircleHelp}
              data-testid="donor-getting-started"
            >
              <div className={styles.gettingStarted}>
                <ol>
                  {introduction.map((step, index) => (
                    <li key={step.title}>
                      <span className={styles.stepNumber} aria-hidden="true">
                        {number(index + 1)}
                      </span>
                      <div>
                        <h3>{tx(step.title)}</h3>
                        <p>{tx(step.detail)}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </DashboardDisclosure>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
