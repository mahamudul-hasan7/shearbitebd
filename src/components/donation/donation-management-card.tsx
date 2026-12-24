"use client";
import { DemoBadge } from "@/components/ui/demo-badge";
import { getUiLocale } from "@/lib/i18n/locale";
import { useUiText } from "@/lib/i18n/use-ui-text";

import { Eye, Navigation, ShieldCheck, Zap } from "lucide-react";
import { DonationPhoto } from "./donation-photo";
import { pickupDeadline } from "@/lib/pickup-deadline";
import Link from "next/link";
import { RescueClock } from "@/components/donor/rescue-clock";
import {
  formatDonationDateTime,
  formatDonationQuantity,
} from "@/features/donations/donation-presentation";
import { FOOD_CATEGORY_LABELS } from "@/lib/constants/domain";
import { DonationStatus } from "@/lib/constants/statuses";
import { buildRescueProgress } from "@/lib/rescue-progress";
import { ROUTES } from "@/lib/routes";
import type { DonationView } from "@/types/domain";
import { cn } from "@/lib/utils";

const CLOCK_STATUSES = new Set<DonationStatus>([
  DonationStatus.PUBLISHED,
  DonationStatus.AVAILABLE,
  DonationStatus.RESERVED,
  DonationStatus.ASSIGNED,
]);

const STATUS_BADGE_CONFIG: Record<
  DonationStatus,
  { label: string; bg: string; text: string; border: string; dot: string }
> = {
  [DonationStatus.DRAFT]: {
    label: "খসড়া তালিকা",
    bg: "bg-slate-100",
    text: "text-slate-700",
    border: "border-slate-200",
    dot: "bg-slate-400",
  },
  [DonationStatus.PUBLISHED]: {
    label: "উদ্বৃত্ত খাবার প্রস্তুত",
    bg: "bg-emerald-50",
    text: "text-emerald-800",
    border: "border-emerald-200",
    dot: "bg-emerald-500",
  },
  [DonationStatus.AVAILABLE]: {
    label: "উদ্ধারের অপেক্ষায়",
    bg: "bg-emerald-50",
    text: "text-emerald-800",
    border: "border-emerald-200",
    dot: "bg-emerald-500",
  },
  [DonationStatus.RESERVED]: {
    label: "এনজিও ক্লেইম করেছে",
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-200",
    dot: "bg-amber-500",
  },
  [DonationStatus.ASSIGNED]: {
    label: "রাইডার নির্ধারিত · পথে",
    bg: "bg-sky-50",
    text: "text-sky-800",
    border: "border-sky-200",
    dot: "bg-sky-500 animate-pulse",
  },
  [DonationStatus.PICKED_UP]: {
    label: "পিকআপ সম্পন্ন · ট্রানজিটে",
    bg: "bg-indigo-50",
    text: "text-indigo-800",
    border: "border-indigo-200",
    dot: "bg-indigo-500 animate-pulse",
  },
  [DonationStatus.DELIVERED]: {
    label: "শেল্টারে পৌঁছেছে",
    bg: "bg-teal-50",
    text: "text-teal-800",
    border: "border-teal-200",
    dot: "bg-teal-500",
  },
  [DonationStatus.DISTRIBUTED]: {
    label: "সফল বিতরণ সম্পন্ন",
    bg: "bg-emerald-100/80",
    text: "text-emerald-900",
    border: "border-emerald-300",
    dot: "bg-emerald-600",
  },
  [DonationStatus.CANCELLED]: {
    label: "বাতিলকৃত",
    bg: "bg-slate-100",
    text: "text-slate-600",
    border: "border-slate-200",
    dot: "bg-slate-400",
  },
  [DonationStatus.EXPIRED]: {
    label: "মেয়াদোত্তীর্ণ",
    bg: "bg-rose-50",
    text: "text-rose-800",
    border: "border-rose-200",
    dot: "bg-rose-500",
  },
  [DonationStatus.DISPUTED]: {
    label: "পর্যালোচনায়",
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-200",
    dot: "bg-amber-500",
  },
};

export function DonationManagementCard({ donation }: { donation: DonationView }) {
  const tx = useUiText();
  const isUrgent = donation.priority === "URGENT" || donation.priority === "HIGH";
  const badgeConfig = STATUS_BADGE_CONFIG[donation.status] ?? {
    label: donation.status,
    bg: "bg-slate-100",
    text: "text-slate-700",
    border: "border-slate-200",
    dot: "bg-slate-400",
  };
  const currentClaim =
    donation.status === DonationStatus.AVAILABLE && donation.latestClaim?.status === "CANCELLED"
      ? undefined
      : donation.latestClaim;
  const claimIsNewer =
    currentClaim &&
    (!donation.updatedAt || Date.parse(currentClaim.updatedAt) >= Date.parse(donation.updatedAt));
  const progress = buildRescueProgress({
    scope: "donation",
    status: claimIsNewer ? currentClaim.status : donation.status,
    routeStage: currentClaim?.routeStage,
    publishedAt: donation.publishedAt,
    reservedAt: currentClaim?.reservedAt,
    assignedAt: currentClaim?.assignedAt,
    pickedUpAt: currentClaim?.pickedUpAt,
    deliveredAt: currentClaim?.deliveredAt,
    distributedAt: currentClaim?.distributedAt,
    updatedAt: claimIsNewer ? currentClaim.updatedAt : donation.updatedAt,
    cancellationReason: donation.cancellationReason,
  });
  const isInRescue = [
    DonationStatus.RESERVED,
    DonationStatus.ASSIGNED,
    DonationStatus.PICKED_UP,
    DonationStatus.DELIVERED,
  ].includes(donation.status);
  const isCompleted = donation.status === DonationStatus.DISTRIBUTED;
  const isCancelled = progress.state === "cancelled";
  const isExpired = progress.state === "expired";
  const isPaused = progress.state === "paused";
  const isExceptional = isCancelled || isExpired || isPaused;

  return (
    <article className="min-w-0 rounded-2xl border border-white bg-white/90 p-3 shadow-sm sm:p-4">
      <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[9rem_minmax(0,1fr)] xl:grid-cols-[11rem_minmax(0,1fr)_auto]">
        <div className="relative h-20 overflow-hidden rounded-xl sm:h-28">
          <DonationPhoto thumbnail
            fill
            donation={donation}
            sizes="(max-width: 639px) 72px, 180px"
            className="object-cover"
          />
        </div>
        <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
          <h3 className="font-heading font-bold text-ink-900 sm:text-lg">
            {donation.title}
            <DemoBadge show={donation.isDemo} />
          </h3>
          <p className="text-xs text-muted-600 sm:text-sm">
            {formatDonationQuantity(donation)} · {donation.pickup.approximateArea}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className={cn("rounded-full px-2.5 py-1", badgeConfig.bg, badgeConfig.text)}>
              {tx(
                donation.status === DonationStatus.AVAILABLE ? "Waiting for an NGO" : badgeConfig.label,
              )}
            </span>
            {isUrgent && <Zap className="size-4 text-amber-700" aria-label={tx("জরুরি")} />}
            {CLOCK_STATUSES.has(donation.status) && (
              <RescueClock
                deadline={pickupDeadline(donation.safePickupDeadline, donation.pickup.windowEnd)}
                status={donation.status}
                compact
              />
            )}
          </div>
        </div>
        <div className="col-span-full grid gap-2 sm:grid-cols-2 xl:col-auto xl:grid-cols-1">
          {isInRescue && (
            <Link
              href={ROUTES.donor.donationTracking(donation.id)}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white"
            >
              <Navigation size={16} />
              {tx("লাইভ উদ্ধার ট্র্যাকিং")}
            </Link>
          )}
          <Link
            href={ROUTES.donor.donation(donation.id)}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-700/20 px-4 text-sm font-bold text-emerald-800"
          >
            <Eye size={16} />
            {tx("View post")}
          </Link>
        </div>
      </div>
      <details className="mt-2 text-xs text-slate-600">
        <summary className="cursor-pointer py-2 font-semibold">
          {tx("রেসকিউ প্রসেস ট্র্যাকার")} · #{donation.id.slice(-6).toUpperCase()}
        </summary>
        <p>
          {tx(FOOD_CATEGORY_LABELS[donation.category])} · {donation.description}
        </p>
        <p>
          {tx("নিরাপদ খাওয়ার সময়")} · {formatDonationDateTime(donation.safePickupDeadline)}
        </p>
        {/* 6-Step Rescue Journey Milestone Tracker */}
        <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/50 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-heading">
            <span className="flex items-center gap-1 font-bold text-slate-500">
              <ShieldCheck className="size-3.5 text-emerald-600" />
              {tx("রেসকিউ প্রসেস ট্র্যাকার")}
            </span>
            <span
              className={cn(
                "font-bold",
                isCancelled
                  ? "text-rose-700"
                  : isExpired || isPaused
                    ? "text-amber-700"
                    : "text-emerald-700",
              )}
            >
              {isCancelled
                ? tx("বাতিল: {0} ধাপে থেমেছে", tx(progress.stoppedAtLabel))
                : isExpired
                  ? tx("মেয়াদ শেষ: {0} ধাপে থেমেছে", tx(progress.stoppedAtLabel))
                  : isPaused
                    ? tx("স্থগিত: {0} ধাপে যাচাই চলছে", tx(progress.stoppedAtLabel))
                    : isCompleted
                      ? tx("বিতরণ সফলভাবে সম্পন্ন")
                      : isInRescue
                        ? tx("উদ্ধার ও ডেলিভারি চলমান")
                        : donation.status === DonationStatus.DRAFT
                          ? tx("খসড়া সংরক্ষিত")
                          : tx("ক্লেইমের অপেক্ষায়")}
            </span>
          </div>
          <div className="grid grid-cols-6 gap-1 sm:gap-1.5">
            {progress.steps.map((step) => {
              const stoppedHere = isExceptional && step.current;
              const barColor =
                isCancelled && stoppedHere
                  ? "bg-rose-600"
                  : (isExpired || isPaused) && stoppedHere
                    ? "bg-amber-500"
                    : step.done
                      ? "bg-emerald-600"
                      : step.current
                        ? "bg-emerald-500 animate-pulse"
                        : "bg-slate-200";
              const textColor =
                isCancelled && stoppedHere
                  ? "text-rose-800"
                  : (isExpired || isPaused) && stoppedHere
                    ? "text-amber-800"
                    : step.done || (step.current && !isExceptional)
                      ? "text-emerald-800"
                      : "text-slate-400";
              return (
                <div key={step.id} className="min-w-0 text-center">
                  <div className={cn("h-1.5 rounded-full transition-all duration-300", barColor)} />
                  <span
                    className={cn("mt-1.5 block truncate text-[10px] font-bold", textColor)}
                    title={tx(step.label)}
                  >
                    {tx(step.label)}
                  </span>
                </div>
              );
            })}
          </div>
          {donation.cancellationReason && isCancelled && (
            <p className="mt-2 truncate text-[11px] font-medium text-rose-800">
              {tx("Reason: {0}", donation.cancellationReason)}
            </p>
          )}
        </div>
        <span className="text-[11px] text-slate-400 font-medium">
          {tx("আপডেট:")}{" "}
          {new Date(donation.updatedAt).toLocaleTimeString(getUiLocale(), {
            hour: "numeric",
            minute: "numeric",
            hour12: true,
          })}
        </span>
      </details>
    </article>
  );
}
