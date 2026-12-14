"use client";
import { ReviewQueue } from "@/components/dashboard/review-queue";
import { LoadingSpinner } from "@/components/ui/loading-spinner";

import { UiText } from "@/lib/i18n/ui-text-node";
import { useUiText } from "@/lib/i18n/use-ui-text";

import {
  CheckCircle2,
  Clock3,
  Download,
  PackageOpen,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { downloadCsv } from "@/lib/export-csv";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { DonationManagementCard } from "@/components/donation/donation-management-card";
import { DonorDonationArchiveList } from "@/features/donations/donor-donation-archive";
import { CollectionToolbar } from "@/components/portal/collection-toolbar";
import { PortalShell } from "@/components/layout/portal-shell";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DONATION_TABS, matchesDonationTab, type DonationTabKey } from "@/features/donations/donation-management";
import { FoodCategory, FOOD_CATEGORY_LABELS, PriorityLevel } from "@/lib/constants/domain";
import { newestPostFirst } from "@/features/donor-dashboard/active-donation";
import { DonationStatus } from "@/lib/constants/statuses";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { asyncState, toServiceError, type AsyncState } from "@/services/shared";
import { donationService } from "@/services/donation.service";
import { useMockAuth } from "@/features/auth/mock-auth";
import type { DonationView } from "@/types/domain";

type DonationSort = "deadline" | "updated" | "newest";

const BENGALI_TAB_LABELS: Record<DonationTabKey, string> = {
  all: "সকল অনুদান",
  active: "চলমান ও পিকআপ",
  review: "Under review",
  drafts: "Drafts",
  completed: "বিতরণ সম্পন্ন",
  archived: "Cancelled / Expired",
  matched: "এনজিও ক্লেইমকৃত",
  scheduled: "রাইডার নির্ধারিত",
  cancelled: "বাতিলকৃত",
  expired: "মেয়াদোত্তীর্ণ",
};

export function DonorDonationList() {
  const tx = useUiText();
  const { session } = useMockAuth();
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => {
    const refresh = () => setRetryKey(value => value + 1);
    window.addEventListener("sharebite:review-changed", refresh);
    return () => window.removeEventListener("sharebite:review-changed", refresh);
  }, []);
  const [state, setState] = useState<AsyncState<DonationView[]>>(() => asyncState.loading());
  const [tab, setTab] = useState<DonationTabKey>("all");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<FoodCategory | "all">("all");
  const [priority, setPriority] = useState<PriorityLevel | "all">("all");
  const [sort, setSort] = useState<DonationSort>("newest");

  useEffect(() => {
    const controller = new AbortController();
    donationService
      .list({}, { signal: controller.signal })
      .then((donations) => setState(asyncState.success(donations)))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState(asyncState.error(toServiceError(error)));
      });
    return () => controller.abort();
  }, [retryKey, session?.id]);

  const donations = useMemo(() => state.data ?? [], [state.data]);

  const tabCounts = useMemo(
    () =>
      Object.fromEntries(
        DONATION_TABS.map((item) => [
          item.key,
          donations.filter((donation) => matchesDonationTab(donation.status, item.key)).length,
        ])
      ) as Record<DonationTabKey, number>,
    [donations]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return donations
      .filter((donation) => {
        if (!matchesDonationTab(donation.status, tab)) return false;
        if (category !== "all" && donation.category !== category) return false;
        if (priority !== "all" && donation.priority !== priority) return false;
        if (
          query &&
          !`${donation.title} ${donation.description} ${donation.id} ${donation.pickup.approximateArea}`
            .toLowerCase()
            .includes(query)
        )
          return false;
        return true;
      })
      .sort((left, right) => {
        if (sort === "updated") return Date.parse(right.updatedAt) - Date.parse(left.updatedAt);
        if (sort === "newest") return newestPostFirst(left, right);
        return Date.parse(left.safePickupDeadline) - Date.parse(right.safePickupDeadline);
      });
  }, [category, donations, priority, search, sort, tab]);

  function resetFilters() {
    setSearch("");
    setCategory("all");
    setPriority("all");
    setTab("all");
    setSort("newest");
  }

  const activeRescuesCount = tabCounts.active;
  const completedDonations = donations.filter((item) => item.status === DonationStatus.DISTRIBUTED);
  const completedCount = completedDonations.length;
  const completedMeals = completedDonations.reduce((sum, item) => sum + item.quantity.estimatedMeals, 0);

  function exportDonationsCsv() {
    downloadCsv(
      `sharebite-donor-donations-${tab}`,
      [
        "Donation ID",
        "Title",
        "Status",
        "Category",
        "Priority",
        "Quantity",
        "Unit",
        "Estimated Meals",
        "Pickup Area",
        "Safe Deadline",
        "Published At",
      ],
      filtered.map((item) => [
        item.id,
        item.title,
        item.status,
        item.category,
        item.priority,
        item.quantity.value,
        item.quantity.unit,
        item.quantity.estimatedMeals,
        item.pickup.approximateArea,
        item.safePickupDeadline,
        item.publishedAt || "",
      ]),
    );
  }

  return (
    <PortalShell
      role="donor"
      activeHref={ROUTES.donor.donations}
      title={tx("আমার খাদ্য অনুদানসমূহ")}
      description={tx("ক্যাফেটেরিয়া ও রেস্তোরাঁর উদ্বৃত্ত খাবারের তালিকা তৈরি, লাইভ স্ট্যাটাস মনিটরিং এবং ভলান্টিয়ার হ্যান্ডওভার ট্র্যাকিং।")}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {filtered.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Download className="size-4" />}
              onClick={exportDonationsCsv}
            >
              {tx("Export CSV")}
            </Button>
          )}
          <Link
            href={ROUTES.donor.newDonation}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors font-heading"
          >
            <Plus className="size-4 stroke-[2.5]" />
            <span><UiText source={"নতুন খাবার পোস্ট করুন"} /></span>
          </Link>
        </div>
      }
      profileName="UIU Central Cafeteria"
      profileDescription={tx("ভেরিফাইড খাদ্য দাতা")}
      avatarInitials="UI"
      notificationHref={ROUTES.donor.notifications}
      unreadNotifications={1}
    >
      {state.status === "loading" && !state.data && (
        <LoadingSpinner label={tx("খাদ্য অনুদান লোড হচ্ছে...")} />
      )}

      {state.status === "error" && !state.data && (
        <Alert
          tone="danger"
          title={tx("খাদ্য তালিকা লোড করা যায়নি")}
          description={tx(state.error.message)}
          action={
            <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<RefreshCw className="size-4" />}
              onClick={() => setRetryKey((current) => current + 1)}
            ><UiText source={"আবার চেষ্টা করুন"} /></Button>
          }
        />
      )}

      {state.data && (
        <div className="space-y-6">
          {/* 1. Clear Operational KPI Summary Cards */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label={tx("Donation overview")}>
            <div className="liquid-glass-tile rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600 font-heading">{tx("মোট অনুদান পোস্ট")}</span>
                <span className="grid size-8 place-items-center rounded-xl bg-slate-500/12 text-slate-700 ring-1 ring-slate-300/40">
                  <PackageOpen className="size-4" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-black text-slate-900 font-heading">
                {tx("{0}টি", donations.length)}
              </p>
              <p className="text-[11px] text-slate-500 font-medium">{tx("ক্যাফেটেরিয়ার তালিকা")}</p>
            </div>

            <div className="liquid-glass-tile rounded-2xl border-sky-200/80 bg-sky-100/40 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600 font-heading">{tx("চলমান রেসকিউ")}</span>
                <span className="grid size-8 place-items-center rounded-xl bg-sky-500/15 text-sky-700 ring-1 ring-sky-300/40">
                  <Clock3 className="size-4" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-black text-sky-800 font-heading">
                {tx("{0}টি", activeRescuesCount)}
              </p>
              <p className="text-[11px] text-sky-700 font-medium">{tx("পিকআপ ও ডেলিভারি সক্রিয়")}</p>
            </div>

            <div className="liquid-glass-tile rounded-2xl border-emerald-200/80 bg-emerald-100/40 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600 font-heading">{tx("সফল বিতরণ সম্পন্ন")}</span>
                <span className="grid size-8 place-items-center rounded-xl bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-300/40">
                  <CheckCircle2 className="size-4" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-black text-emerald-800 font-heading">
                {tx("{0}টি", completedCount)}
              </p>
              <p className="text-[11px] text-emerald-700 font-medium">{tx("{0} বেলার খাবার বিতরণ হয়েছে", completedMeals)}</p>
            </div>

            <div className="liquid-glass-tile rounded-2xl border-emerald-200/80 bg-emerald-100/40 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600 font-heading">{tx("খাদ্য সুরক্ষা স্কোর")}</span>
                <span className="grid size-8 place-items-center rounded-xl bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-300/40">
                  <ShieldCheck className="size-4" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-black text-emerald-900 font-heading">
                {tx("১০০%")}</p>
              <p className="text-[11px] text-emerald-700 font-medium">{tx("নিরাপদ কোল্ড-চেইন মান")}</p>
            </div>
          </section>

          {/* 2. Streamlined Navigation Tabs & Filters Bar */}
          <CollectionToolbar label={tx("Donation filters")}>
            {/* Keep drafts separate from published rescues. */}
            <div className="flex gap-1.5 overflow-x-auto scrollbar-none pb-1 text-xs font-bold font-heading">
              {DONATION_TABS.map((item) => {
                if (item.key === "drafts" && !tabCounts.drafts && tab !== "drafts") return null;
                const isActive = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    aria-pressed={isActive}
                    className={cn(
                      "shrink-0 inline-flex items-center gap-2 rounded-xl px-4 py-2 transition-all cursor-pointer",
                      isActive
                        ? "bg-emerald-600 text-white font-black shadow-xs"
                        : "bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    )}
                  >
                    <span>{tx(BENGALI_TAB_LABELS[item.key] ?? item.label)}</span>
                    <span
                      className={cn(
                        "rounded-md px-1.5 py-0.5 text-[10px]",
                        isActive ? "bg-emerald-700 text-white" : "bg-white text-slate-700 shadow-2xs"
                      )}
                    >
                      {tabCounts[item.key] ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Bottom Row: Search & Filters */}
            <div className="grid gap-2.5 sm:grid-cols-12 items-center pt-2 border-t border-slate-100">
              {/* Search Bar */}
              <div className="relative sm:col-span-5">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
                <input
                  type="text"
                  aria-label={tx("Search donations")}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tx("খাবারের নাম, রেফারেন্স কোড বা এলাকা দিয়ে খুঁজুন...")}
                  className="h-9.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9.5 pr-4 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-emerald-500 focus:outline-hidden transition-all"
                />
              </div>

              {/* Category Dropdown */}
              <div className="sm:col-span-3">
                <select
                  aria-label={tx("Food category")}
                  value={category}
                  onChange={(e) => setCategory(e.target.value as FoodCategory | "all")}
                  className="h-9.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-semibold text-slate-800 focus:bg-white focus:border-emerald-500 focus:outline-hidden"
                >
                  <option value="all">{tx("সব ধরনের খাবার")}</option>
                  {Object.values(FoodCategory).map((item) => (
                    <option key={item} value={item}>
                      {tx(FOOD_CATEGORY_LABELS[item])}
                    </option>
                  ))}
                </select>
              </div>

              {/* Sort Dropdown */}
              <div className="sm:col-span-4">
                <select
                  aria-label={tx("Sort donations")}
                  value={sort}
                  onChange={(e) => setSort(e.target.value as DonationSort)}
                  className="h-9.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-semibold text-slate-800 focus:bg-white focus:border-emerald-500 focus:outline-hidden"
                >
                  <option value="deadline">{tx("নিরাপদ মেয়াদ (জরুরি আগে)")}</option>
                  <option value="updated">{tx("সম্প্রতি আপডেট")}</option>
                  <option value="newest">{tx("নতুন পোস্টকৃত")}</option>
                </select>
              </div>
            </div>
          </CollectionToolbar>

          {/* Results Summary & Reset Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs font-heading">
            <p className="font-bold text-slate-500">
              {tx("প্রদর্শিত হচ্ছে")}{" "}
              <span className="text-slate-900 font-black">{tx("{0}টি", filtered.length)}</span>{" "}
              {tx("অনুদান (সর্বমোট")} {donations.length} {tx("টির মধ্যে)")}
            </p>
            {(search || category !== "all" || priority !== "all" || tab !== "all" || sort !== "newest") && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 font-bold text-emerald-700 hover:text-emerald-900 hover:underline cursor-pointer"
              >
                <RotateCcw className="size-3.5" />
                <span>{tx("সব ফিল্টার মুছুন")}</span>
              </button>
            )}
          </div>

          {/* 3. Donations Cards Stream */}
          {donations.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-14 text-center shadow-2xs">
              <PackageOpen className="mx-auto size-12 stroke-[1.5] text-slate-300" />
              <h3 className="mt-4 text-lg font-black text-slate-900 font-heading">
                {tx("এখনও কোনো খাদ্য অনুদান তালিকাভুক্ত হয়নি")}</h3>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                {tx("আপনার ক্যাফেটেরিয়া বা রেস্তোরাঁর উদ্বৃত্ত খাবারের প্রথম পোস্ট দিয়ে খাদ্য উদ্ধার কার্যক্রমে অংশ নিন।")}</p>
              <Link
                href={ROUTES.donor.newDonation}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 transition-colors font-heading"
              >
                <Plus className="size-4" /> {tx("নতুন খাবার পোস্ট করুন")}</Link>
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center shadow-2xs">
              <PackageOpen className="mx-auto size-10 text-slate-400" />
              <h3 className="mt-3 text-base font-black text-slate-900 font-heading">
                {tx("এই ফিল্টারে কোনো অনুদান পাওয়া যায়নি")}</h3>
              <p className="mt-1 text-xs text-slate-500">
                {tx("অনুগ্রহ করে সার্চ কীওয়ার্ড পরিবর্তন করুন অথবা ফিল্টার রিসেট করুন।")}</p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 font-heading cursor-pointer"
              >
                {tx("সব অনুদান দেখুন")}</button>
            </div>
          ) : (
            (() => {
              const activeDonations = filtered.filter(d => matchesDonationTab(d.status, "active"));
              const held = filtered.filter(d => d.status === DonationStatus.DISPUTED);
              const drafts = filtered.filter(d => d.status === DonationStatus.DRAFT);
              const completed = filtered.filter(d => matchesDonationTab(d.status, "completed"));
              const archiveDonations = filtered.filter(d => matchesDonationTab(d.status, "archived"));
              return (
                <div className="grid gap-7">
                  {activeDonations.length > 0 && (
                    <section className="grid gap-4 sm:gap-5" aria-label={tx("Active & live donations")}>
                      {(archiveDonations.length + completed.length + held.length + drafts.length) > 0 && (
                        <div className="flex items-center justify-between gap-2 px-1">
                          <h2 className="text-base font-black text-slate-900 font-heading">
                            {tx("Active & live donations")}
                          </h2>
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-black text-emerald-800">
                            {tx("{0} active", activeDonations.length)}
                          </span>
                        </div>
                      )}
                      {activeDonations.map((donation) => (
                        <DonationManagementCard key={donation.id} donation={donation} />
                      ))}
                    </section>
                  )}

                  <ReviewQueue items={held.map(post => ({
                    id: post.id, title: post.title, isDemo: post.isDemo, href: ROUTES.donor.donation(post.id),
                  }))} />
                  {drafts.length > 0 && (
                    <section className="grid gap-3.5">
                      <h2 className="text-base font-bold">{tx("Drafts")}</h2>
                      {drafts.map(draft => <DonationManagementCard key={draft.id} donation={draft} />)}
                    </section>
                  )}
                  {[
                    { label: "Distribution completed", items: completed },
                    { label: "Cancelled / Expired", items: archiveDonations },
                  ].map(({ label, items }) => items.length > 0 && (
                    <section key={label} className="grid gap-3.5" aria-label={tx(label)}>
                      <h2 className="text-base font-bold">{tx(label)} ({items.length})</h2>
                      <DonorDonationArchiveList donations={items} />
                    </section>
                  ))}
                </div>
              );
            })()
          )}
        </div>
      )}
    </PortalShell>
  );
}
