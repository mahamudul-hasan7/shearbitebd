"use client";
import { DemoBadge } from "@/components/ui/demo-badge";
import { getUiLocale } from "@/lib/i18n/locale";
import { useUiText } from "@/lib/i18n/use-ui-text";

import {
  CalendarClock,
  CheckCircle2,
  Eye,
  FileCheck2,
  KeyRound,
  MapPin,
  Navigation,
  ShieldCheck,
  Utensils,
  Zap,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { RescueClock } from "@/components/donor/rescue-clock";
import { donationImageUrl, formatDonationDateTime, formatDonationQuantity } from "@/features/donations/donation-presentation";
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
    donation.status === DonationStatus.AVAILABLE &&
    donation.latestClaim?.status === "CANCELLED"
      ? undefined
      : donation.latestClaim;
  const claimIsNewer =
    currentClaim &&
    (!donation.updatedAt ||
      Date.parse(currentClaim.updatedAt) >= Date.parse(donation.updatedAt));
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
    <div className="liquid-glass-card group overflow-hidden rounded-2xl sm:rounded-3xl transition-all duration-300 hover:border-emerald-500/70 hover:shadow-xl">
      <div className="grid lg:grid-cols-[16rem_minmax(0,1fr)]">
        {/* 1. Food Visual Thumbnail */}
        <div className="relative min-h-52 overflow-hidden bg-slate-100 lg:min-h-full">
          <Image
            src={donationImageUrl(donation)} unoptimized={donationImageUrl(donation).startsWith("/api/photos/")}
            alt={donation.title}
            fill
            sizes="(max-width: 1024px) 100vw, 16rem"
            className="object-cover transition duration-500 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />

          {/* Status Badge Tag */}
          <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold backdrop-blur-md shadow-xs font-heading",
                badgeConfig.bg,
                badgeConfig.text,
                "border",
                badgeConfig.border
              )}
            >
              <span className={cn("size-2 rounded-full", badgeConfig.dot)} />
              <span>{tx(badgeConfig.label)}</span>
            </span>

            {isUrgent && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 shadow-xs font-heading">
                <Zap className="size-3 fill-slate-950" />
                {tx("জরুরি")}</span>
            )}
          </div>

          {/* Reference ID Pill */}
          <div className="absolute bottom-3 left-3 text-white">
            <span className="rounded-lg bg-black/50 px-2 py-0.5 text-[10px] font-mono font-bold tracking-wider backdrop-blur-xs">
              {tx("রেফারেন্স: #")}{donation.id.slice(-6).toUpperCase()}
            </span>
          </div>
        </div>

        {/* 2. Main Details & Status Body */}
        <div className="p-5 sm:p-6 flex flex-col justify-between space-y-4">
          <div>
            {/* Top Category & Rescue Countdown */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <span className="inline-block rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-black text-emerald-800 font-heading">
                  {tx(FOOD_CATEGORY_LABELS[donation.category])}
                </span>
                <h3 className="mt-1.5 text-lg sm:text-xl font-black text-slate-900 group-hover:text-emerald-700 transition-colors font-heading leading-snug">
                  {donation.title}<DemoBadge show={donation.isDemo} />
                </h3>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600 font-normal">
                  {donation.description}
                </p>
              </div>

              {CLOCK_STATUSES.has(donation.status) && (
                <div className="shrink-0 self-start sm:self-auto">
                  <RescueClock deadline={donation.safePickupDeadline} status={donation.status} compact />
                </div>
              )}
            </div>

            {/* 3 Core Info Badges */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-heading">
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <span className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase">
                  <Utensils className="size-3.5 text-emerald-600" /> {tx("খাবারের পরিমাণ")}</span>
                <p className="mt-1 text-sm font-black text-slate-900">
                  {formatDonationQuantity(donation)}
                </p>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <span className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase">
                  <MapPin className="size-3.5 text-emerald-600" /> {tx("পিকআপ অবস্থান")}</span>
                <p className="mt-1 text-xs font-black text-slate-800 truncate">
                  {donation.pickup.approximateArea}
                </p>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <span className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase">
                  <CalendarClock className="size-3.5 text-emerald-600" /> {tx("নিরাপদ খাওয়ার সময়")}</span>
                <p className="mt-1 text-xs font-black text-slate-800 truncate">
                  {formatDonationDateTime(donation.safePickupDeadline)}
                </p>
              </div>
            </div>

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
          </div>

          {/* 3. Action Buttons & Operational Footer */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {isInRescue ? (
                <>
                  <Link
                    href={ROUTES.donor.donationTracking(donation.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors font-heading"
                  >
                    <Navigation className="size-3.5" />
                    <span>{tx("লাইভ উদ্ধার ট্র্যাকিং")}</span>
                  </Link>
                  <Link
                    href={ROUTES.donor.donation(donation.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 transition-colors font-heading shadow-2xs"
                  >
                    <KeyRound className="size-3.5 text-emerald-600" />
                    <span>{tx("হ্যান্ডওভার ওটিপি পিন")}</span>
                  </Link>
                </>
              ) : isCompleted ? (
                <>
                  <Link
                    href={ROUTES.donor.donation(donation.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors font-heading"
                  >
                    <FileCheck2 className="size-3.5" />
                    <span>{tx("বিতরণ অডিট রসিদ ও ফটো")}</span>
                  </Link>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                    <CheckCircle2 className="size-3.5" /> {tx("১০০% নিরাপদ বিতরণ")}</span>
                </>
              ) : (
                <>
                  <Link
                    href={ROUTES.donor.donation(donation.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors font-heading"
                  >
                    <Eye className="size-3.5" />
                    <span>{tx("বিস্তারিত দেখুন ও পরিচালনা")}</span>
                  </Link>
                </>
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
          </div>
        </div>
      </div>
    </div>
  );
}
