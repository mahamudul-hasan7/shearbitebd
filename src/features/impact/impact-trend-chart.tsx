"use client";

import { AnalyticsTrendChart } from "@/components/charts/analytics-charts";
import { useUiText } from "@/lib/i18n/use-ui-text";
import type { NGOImpactAnalytics } from "@/services";

export function ImpactTrendChart({ points }: { points: NGOImpactAnalytics["trend"] }) {
  const tx = useUiText();
  return (
    <AnalyticsTrendChart
      points={points.map((point) => ({
        label: point.label,
        primary: point.meals,
        secondary: point.beneficiaries,
      }))}
      secondaryColor="#0d9488"
      primaryLabel={tx("Meals")}
      secondaryLabel={tx("People")}
      ariaLabel={tx("Meals distributed over time")}
      emptyMessage="No completed distributions in this period."
    />
  );
}
