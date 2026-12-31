"use client";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import type { DonorDashboardData } from "@/features/donor-dashboard/types";
import { Award, Package, UsersRound, Utensils } from "lucide-react";

export function DonorImpactGrid({
  stats,
}: {
  stats: DonorDashboardData["stats"];
}) {
  const tx = useUiText();
  const bn = useLanguage().language === "bn";
  const num = (n: number) => n.toLocaleString(bn ? "bn-BD" : "en-BD");
  const metrics = [
    [
      "meals",
      Utensils,
      tx("Meals distributed"),
      num(stats.mealsRescued),
      "bg-emerald-50 text-emerald-800",
    ],
    [
      "ngos",
      UsersRound,
      tx("NGOs supported"),
      num(stats.ngosHelped),
      "bg-blue-50 text-blue-800",
    ],
    [
      "posts",
      Package,
      tx("Food posts"),
      num(stats.totalDonations),
      "bg-violet-50 text-violet-800",
    ],
    [
      "score",
      Award,
      bn ? "ডোনার স্কোর" : "Donor score",
      num(stats.donorScore) + "/" + num(100),
      "bg-amber-50 text-amber-800",
    ],
  ] as const;
  return (
    <div
      data-testid="donor-impact"
      className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 xl:gap-4"
    >
      {metrics.map(([id, Icon, label, value, color]) => (
        <div
          key={id}
          data-stat={id}
          className="liquid-glass-card grid grid-cols-[auto_minmax(0,1fr)] min-w-0 items-center gap-x-2 rounded-2xl p-3 xl:gap-x-3 xl:p-4"
          title={id === "score" ? tx(stats.donorScoreDescription) : undefined}
        >
          <span
            className={
              "row-span-2 grid size-8 shrink-0 place-items-center rounded-xl xl:size-11 " +
              color
            }
          >
            <Icon size={20} aria-hidden />
          </span>

          <span className="self-end text-sm text-muted-600 [overflow-wrap:anywhere]">
            {label}
          </span>
          <p className="self-start text-lg font-bold tabular-nums xl:text-2xl [overflow-wrap:anywhere]">
            {value}
          </p>
        </div>
      ))}
    </div>
  );
}
