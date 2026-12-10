"use client";

import { getUiLocale } from "@/lib/i18n/locale";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { MapPin } from "lucide-react";
import type { NGOImpactAnalytics } from "@/services";

export function ImpactAreaList({ areas }: { areas: NGOImpactAnalytics["topAreas"] }) {
  const tx = useUiText();
  const locale = getUiLocale();
  if (areas.length === 0) {
    return (
      <p className="p-6 text-center text-sm text-muted-600">
        {tx("Areas appear after a distribution is recorded.")}
      </p>
    );
  }
  const maxBeneficiaries = Math.max(1, ...areas.map((item) => item.beneficiaries));
  return (
    <div className="grid gap-3">
      {areas.map((area, index) => {
        const sharePct = Math.max(8, Math.round((area.beneficiaries / maxBeneficiaries) * 100));
        return (
          <div key={area.area} className="liquid-glass-tile grid gap-2.5 rounded-2xl p-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                <MapPin className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-black text-ink-900">
                  {index + 1}. {area.area}
                </p>
                <p className="mt-0.5 text-xs text-muted-600">
                  {area.distributions.toLocaleString(locale)} {tx("distributions")}
                </p>
              </div>
              <p className="shrink-0 text-sm font-black tabular-nums text-brand-800">
                {area.beneficiaries.toLocaleString(locale)} {tx("people")}
              </p>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-200/80">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500"
                style={{ width: `${sharePct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
