"use client";
import { matchesClaimFilter } from "./types";
import { CollectionFilterTabs, CollectionToolbar, collectionToolbarStyles } from "@/components/portal/collection-toolbar";
import { useUiText } from "@/lib/i18n/use-ui-text";

import { Search, X } from "lucide-react";
import { ClaimStatus } from "@/lib/constants/statuses";
import { CLAIM_FILTERS, type ClaimFilter } from "@/features/claims/types";
import { useLanguage } from "@/lib/i18n/language-context";
import { cn } from "@/lib/utils";
import type { ClaimCoordinationDetails } from "@/services";

export function ClaimFilters({
  items,
  filter,
  search,
  onFilterChange,
  onSearchChange,
}: {
  items: ClaimCoordinationDetails[];
  filter: ClaimFilter;
  search: string;
  onFilterChange: (filter: ClaimFilter) => void;
  onSearchChange: (search: string) => void;
}) {
  const tx = useUiText();
  const { language } = useLanguage();
  const isBn = language === "bn";

  function countFor(value: ClaimFilter) {
    return value === "ALL"
      ? items.length
      : items.filter((item) => matchesClaimFilter(value, item)).length;
  }

  return (
    <CollectionToolbar label={tx("Claim filters")}>
      <CollectionFilterTabs
        label={
          isBn
            ? tx("স্ট্যাটাস অনুসারে ক্লেইম ফিল্টার করুন")
            : tx("Filter claims by status")
        }
        value={filter}
        onChange={onFilterChange}
        options={CLAIM_FILTERS.map((item) => ({
          id: item.value,
          label: isBn ? item.labelBn : item.label,
          count: countFor(item.value),
          tone: item.value === ClaimStatus.EXPIRED ? "danger" : "default",
        }))}
      />

      <div className="relative flex min-w-0 items-center">
        <Search className="pointer-events-none absolute left-3 size-4 text-slate-400" />
        <input
          type="search"
          aria-label={tx("Search claims")}
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={
            isBn
              ? tx("খাদ্যের নাম, দাতা সংস্থা, এলাকা বা ক্লেইম আইডি দিয়ে খুঁজুন...")
              : tx(
                  "Search by food title, donor organization, area, volunteer, or claim ID...",
                )
          }
          className={cn(collectionToolbarStyles.control, "pl-9 pr-9")}
        />
        {search && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            aria-label={isBn ? tx("সার্চ মুছুন") : tx("Clear search")}
            title={isBn ? tx("সার্চ মুছুন") : tx("Clear search")}
            className="absolute right-1.5 grid size-7 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
    </CollectionToolbar>
  );
}
