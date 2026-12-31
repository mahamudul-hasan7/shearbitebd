"use client";
import { liveDonationPriority } from "@/lib/selectors/donation-selectors";
import { useClock } from "@/lib/hooks/use-clock";
import { earliestCollection } from "@/lib/pickup-deadline";
import { getUiLocale } from "@/lib/i18n/locale";
import { ReviewQueue } from "@/components/dashboard/review-queue";
import { LoadingSpinner } from "@/components/ui/loading-spinner";

import { UiText } from "@/lib/i18n/ui-text-node";
import { useUiText } from "@/lib/i18n/use-ui-text";

import {
  Download,
  PackageOpen,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";
import { downloadCsv } from "@/lib/export-csv";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { DonationManagementCard } from "@/components/donation/donation-management-card";
import { DonorDonationArchiveList } from "@/features/donations/donor-donation-archive";
import { CollectionFilterTabs, CollectionToolbar, collectionToolbarStyles } from "@/components/portal/collection-toolbar";
import { PortalShell } from "@/components/layout/portal-shell";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DONATION_TABS, matchesDonationTab, type DonationTabKey } from "@/features/donations/donation-management";
import { FoodCategory, FOOD_CATEGORY_LABELS, PriorityLevel } from "@/lib/constants/domain";
import { newestPostFirst } from "@/features/donor-dashboard/active-donation";
import { DonationStatus } from "@/lib/constants/statuses";
import { ROUTES } from "@/lib/routes";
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

  const now = useClock();
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return donations
      .filter((donation) => {
        if (!matchesDonationTab(donation.status, tab)) return false;
        if (category !== "all" && donation.category !== category) return false;
        if (priority !== "all" && liveDonationPriority(donation, now) !== priority) return false;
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
        return earliestCollection(left, right);
      });
  }, [category, donations, priority, search, sort, tab, now]);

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

  function date(item: DonationView) {
    return new Date(item.publishedAt || item.createdAt).toLocaleDateString(getUiLocale(), { dateStyle: "medium" });
  }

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
        liveDonationPriority(item, now) ?? "",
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
      headerClassName="flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {filtered.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Download className="size-4" />}
              onClick={exportDonationsCsv}
              className="h-11 px-3 text-xs sm:h-9"
            >
              {tx("Export CSV")}
            </Button>
          )}
          <Link
            href={ROUTES.donor.newDonation}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors font-heading"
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
        <div className="space-y-4 sm:space-y-5">
          <CollectionToolbar label={tx("Donation filters")}>
            <CollectionFilterTabs
              label={tx("Donation filters")}
              value={tab}
              onChange={setTab}
              options={DONATION_TABS.filter(
                (item) => !(item.key === "drafts" && !tabCounts.drafts && tab !== "drafts"),
              ).map((item) => ({
                id: item.key,
                label: tx(BENGALI_TAB_LABELS[item.key] ?? item.label),
                count: tabCounts[item.key] ?? 0,
              }))}
            />

            {/* Bottom Row: Search & Filters */}
            <div className="grid gap-2 sm:grid-cols-12 sm:items-center">
              <div className="relative sm:col-span-6">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
                <input
                  type="text"
                  aria-label={tx("Search donations")}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tx("খাবারের নাম, রেফারেন্স কোড বা এলাকা দিয়ে খুঁজুন...")}
                  className={`${collectionToolbarStyles.control} pl-9 pr-3`}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 sm:contents">
                <select
                  aria-label={tx("Food category")}
                  value={category}
                  onChange={(e) => setCategory(e.target.value as FoodCategory | "all")}
                  className={`${collectionToolbarStyles.control} px-2.5 font-semibold sm:col-span-3`}
                >
                  <option value="all">{tx("সব ধরনের খাবার")}</option>
                  {Object.values(FoodCategory).map((item) => (
                    <option key={item} value={item}>
                      {tx(FOOD_CATEGORY_LABELS[item])}
                    </option>
                  ))}
                </select>

                <select
                  aria-label={tx("Sort donations")}
                  value={sort}
                  onChange={(e) => setSort(e.target.value as DonationSort)}
                  className={`${collectionToolbarStyles.control} px-2.5 font-semibold sm:col-span-3`}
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
                {tx("Showing {0} of {1} donations", filtered.length, donations.length)}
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
                    <div data-testid="donation-journal" aria-label={tx("Donation journal")} className="relative grid gap-3 border-l-2 border-emerald-700/20 pl-3 sm:pl-6">
                      {activeDonations.map((donation,i)=>{
                        return <div key={donation.id} className="min-w-0">
                          {(i===0 || date(activeDonations[i-1])!==date(donation)) && <h3 className="relative mb-2 font-bold text-sm text-emerald-950"><span className="absolute -left-[19px] top-1 size-3 rounded-full border-2 border-white bg-emerald-700 sm:-left-[31px]" />{date(donation)}</h3>}
                          <DonationManagementCard donation={donation} />
                        </div>;
                      })}
                    </div>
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
          <details className="rounded-2xl border border-white bg-white/70 px-4 text-sm">
            <summary className="cursor-pointer py-3 font-bold">{tx("Donation summary")} · {tx("{0} active",activeRescuesCount)}</summary>
            <p className="pb-4">{tx("মোট অনুদান পোস্ট")} {donations.length} · {tx("সফল বিতরণ সম্পন্ন")} {completedCount} · {tx("{0} বেলার খাবার বিতরণ হয়েছে",completedMeals)}</p>
          </details>
        </div>
      )}
    </PortalShell>
  );
}
