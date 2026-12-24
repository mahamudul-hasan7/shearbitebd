"use client";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import type { DonorDashboardData } from "@/features/donor-dashboard/types";
import { Award, Package, UsersRound } from "lucide-react";

export function DonorImpactGrid({
  stats,
}: {
  stats: DonorDashboardData["stats"];
}) {
  const tx = useUiText();
  const bn = useLanguage().language === "bn";
  const num = (n: number) => n.toLocaleString(bn ? "bn-BD" : "en-BD");
  return (
    <div
      data-testid="donor-impact"
      className="grid min-w-0 grid-cols-2 items-center gap-3 sm:gap-5 xl:grid-cols-1"
    >
      <div
        data-stat="meals"
        className="relative mx-auto flex aspect-square w-full max-w-44 flex-col items-center justify-center rounded-[50%] bg-white p-3 text-center shadow-sm xl:max-w-52"
      >
        <svg
          aria-hidden="true"
          className="absolute inset-0 -rotate-90"
          viewBox="0 0 120 120"
          fill="none"
          strokeWidth="9"
        >
          <circle cx="60" cy="60" r="54" stroke="#daf4eb" />
          <circle
            cx="60"
            cy="60"
            r="54"
            stroke="#009773"
            pathLength="100"
            strokeDasharray={stats.donorScore + " 100"}
            strokeLinecap="round"
          />
        </svg>
        <p className="text-2xl font-bold tracking-tight text-emerald-950 sm:text-4xl">
          {num(stats.mealsRescued)}
        </p>
        <span className="max-w-24 text-[11px] font-semibold text-emerald-900 sm:text-sm">
          {tx("Meals distributed")}
        </span>
      </div>
      <div className="grid min-w-0 gap-2 text-xs font-semibold sm:text-sm">
        <div
          data-stat="ngos"
          className="flex items-center gap-2 border-b border-emerald-900/10 pb-2"
        >
          <UsersRound size={17} />
          {tx("NGOs supported")}
          <b className="ml-auto">{num(stats.ngosHelped)}</b>
        </div>
        <div data-stat="posts" className="flex items-center gap-2">
          <Package size={17} />
          {tx("Food posts")}
          <b className="ml-auto">{num(stats.totalDonations)}</b>
        </div>
        <div
          className="flex flex-wrap items-center gap-1 rounded-xl bg-amber-50 p-2 text-amber-900 sm:mt-2 sm:p-3"
          title={tx(stats.donorScoreDescription)}
        >
          <Award size={20} />
          {bn ? "ডোনার স্কোর" : "Donor score"}{" "}
          <b className="ml-auto">
            {num(stats.donorScore)}/{num(100)}
          </b>
        </div>
      </div>
    </div>
  );
}
