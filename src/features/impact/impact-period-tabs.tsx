"use client";

import { GlideTabs } from "@/components/motion/glide-tabs";
import { useUiText } from "@/lib/i18n/use-ui-text";
import type { NGOImpactPeriod } from "@/services";

const PERIODS: Array<{ value: NGOImpactPeriod; label: string }> = [
  { value: "WEEK", label: "7 days" },
  { value: "MONTH", label: "30 days" },
  { value: "YEAR", label: "1 year" },
];

export function ImpactPeriodTabs({
  value,
  onChange,
}: {
  value: NGOImpactPeriod;
  onChange: (period: NGOImpactPeriod) => void;
}) {
  const tx = useUiText();
  return (
    <GlideTabs
      tone="brand"
      role="tablist"
      aria-label={tx("Impact date range")}
      className="liquid-glass-pill flex gap-1 rounded-2xl p-1.5"
    >
      {PERIODS.map((period) => (
        <button
          key={period.value}
          type="button"
          role="tab"
          aria-selected={value === period.value}
          onClick={() => onChange(period.value)}
          className={`rounded-xl px-4 py-2 text-sm font-bold transition ${value === period.value ? "bg-brand-600 text-white shadow-sm" : "text-slate-700 hover:bg-white/60"}`}
        >
          {tx(period.label)}
        </button>
      ))}
    </GlideTabs>
  );
}
