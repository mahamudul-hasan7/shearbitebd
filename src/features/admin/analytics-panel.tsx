"use client";

import { AnalyticsTrendChart } from "@/components/charts/analytics-charts";
import { GlideTabs } from "@/components/motion/glide-tabs";
import { Utensils, Users, CircleCheck, Leaf } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";
import { useState } from "react";
import { Activity, Clock3, Download, MapPin, Printer, RefreshCw } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { apiRequest } from "@/services/http";
import { Feedback, useAdminQuery } from "./admin-shared";
import styles from "./admin.module.css";

interface AnalyticsPayload {
  truncated: boolean;
  avgStageMinutes?: {
    reservation: number | null;
    assignment: number | null;
    pickup: number | null;
    delivery: number | null;
  };
  trend: Array<{ start: string; donations: number; distributed: number }>;
  summary: {
    totalDonations: number;
    totalDistributed: number;
    totalExpired: number;
    totalMealsRescued: number;
    totalBeneficiaries: number;
    estimatedCo2PreventedKg: number;
    rescueRatePct: number;
  };
  areaHotspots: Array<{
    area: string;
    donations: number;
    distributed: number;
    expired: number;
    mealsRescued: number;
  }>;
  peakHours: Array<{ hour: number; donations: number; meals: number }>;
  monthlyTrend: Array<{
    month: string;
    donations: number;
    distributed: number;
    expired: number;
    mealsRescued: number;
  }>;
  scheduler: {
    running: boolean;
    intervalMs: number;
    lastRunAt: string | null;
    lastWarningsSent: number;
    totalRuns: number;
    lastError: string | null;
  };
  generatedAt: string;
}

function escapeCsvCell(value: string | number): string {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function AnalyticsPanel() {
  const tx = useUiText();
  const [days, setDays] = useState(0);
  const { language } = useLanguage();
  const query = useAdminQuery<AnalyticsPayload>("/api/admin/analytics" + (days ? "?days=" + days : ""));
  const summary = query.data?.summary;
  const num = (n: number) => n.toLocaleString(language);
  const outcomes = summary
    ? [
        { label: "Distributed", value: summary.totalDistributed, color: "#078367" },
        { label: "Expired", value: summary.totalExpired, color: "#eea041" },
        {
          label: "Other stages",
          value: summary.totalDonations - summary.totalDistributed - summary.totalExpired,
          color: "#569bea",
        },
      ]
    : [];
  const pct = (n: number) => (summary?.totalDonations ? (n * 100) / summary.totalDonations : 0);
  const success = pct(summary?.totalDistributed || 0);
  const expired = pct(summary?.totalExpired || 0);
  const [sweeping, setSweeping] = useState(false);
  const [sweepMsg, setSweepMsg] = useState<string>("");

  async function runSweepNow() {
    setSweeping(true);
    setSweepMsg("");
    try {
      const res = await apiRequest<{ warningsSent: number; checkedAt: string }>("/api/admin/scheduler", {
        method: "POST",
      });
      setSweepMsg(tx("Expiry check complete. Warnings sent: {0}", res.warningsSent));
      query.refresh();
    } catch (error) {
      setSweepMsg(error instanceof Error ? error.message : tx("Could not run expiry check."));
    } finally {
      setSweeping(false);
    }
  }

  function exportCsv() {
    if (!query.data) return;
    const rows = [
      ["Section", "Label", "Donations", "Distributed", "Expired", "MealsRescued"],
      ...query.data.areaHotspots.map((a) => [
        "Area",
        a.area,
        a.donations,
        a.distributed,
        a.expired,
        a.mealsRescued,
      ]),
      ...query.data.monthlyTrend.map((m) => [
        "Month",
        m.month,
        m.donations,
        m.distributed,
        m.expired,
        m.mealsRescued,
      ]),
    ];
    const csv = rows.map((r) => r.map(escapeCsvCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sharebite-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const maxAreaDonations = Math.max(1, ...(query.data?.areaHotspots.map((a) => a.donations) ?? [1]));
  const maxHourDonations = Math.max(1, ...(query.data?.peakHours.map((h) => h.donations) ?? [1]));
  const maxMonthMeals = Math.max(1, ...(query.data?.monthlyTrend.map((m) => m.mealsRescued) ?? [1]));

  return (
    <div className="space-y-4" data-testid="admin-analytics-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <GlideTabs tone="admin" className={styles.pills}>
          {[7, 30, 90, 0].map((n) => (
            <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)}>
              {n ? tx("{0} days", num(n)) : tx("All time")}
            </button>
          ))}
        </GlideTabs>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button
            size="sm"
            variant="outline"
            leftIcon={<Download className="size-4" />}
            disabled={!query.data}
            onClick={exportCsv}
          >
            {tx("Export CSV")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            leftIcon={<Printer className="size-4" />}
            onClick={() => window.print()}
          >
            {tx("Print / PDF")}
          </Button>
        </div>
      </div>

      <Feedback query={query} />
      {sweepMsg && <Alert tone="info" title={sweepMsg} />}

      {query.data && summary && (
        <>
          <p className="text-sm text-slate-600">
            {tx("By post creation date, Dhaka time.")}
            {query.data.truncated && " " + tx("Showing the latest 2,000 posts.")}
          </p>
          <div className={styles.metrics}>
            {(
              [
                ["Meals rescued", num(summary.totalMealsRescued), Utensils, "emerald"],
                ["Beneficiaries served", num(summary.totalBeneficiaries), Users, "blue"],
                ["Rescue success rate", num(summary.rescueRatePct) + "%", CircleCheck, "emerald"],
                ["Est. CO2e prevented", num(summary.estimatedCo2PreventedKg) + " kg", Leaf, "amber"],
              ] as const
            ).map(([label, value, Icon, tone]) => (
              <section className={styles.metric} data-tone={tone} key={label}>
                <span className={styles.metricIcon}>
                  <Icon size={21} />
                </span>
                <p>{tx(label)}</p>
                <strong>{value}</strong>
              </section>
            ))}
          </div>
          <div className={styles.liveGrid}>
            <section className={styles.panel + " p-5"}>
              <h2 className="font-bold mb-2">{tx(days ? "Meal trends" : "Last 6 months trend")}</h2>
              <AnalyticsTrendChart
                primaryLabel={tx("Posted")}
                secondaryLabel={tx("Distributed")}
                unitLabel={tx("posts")}
                ariaLabel={tx("Posting trend")}
                points={
                  days
                    ? query.data.trend.map((p) => ({
                        label: new Date(p.start).toLocaleDateString(language, {
                          timeZone: "Asia/Dhaka",
                          day: "numeric",
                          month: "short",
                        }),
                        primary: p.donations,
                        secondary: p.distributed,
                      }))
                    : query.data.monthlyTrend.map((p) => ({
                        label: p.month,
                        primary: p.donations,
                        secondary: p.distributed,
                      }))
                }
              />
            </section>
            <section className={styles.panel + " p-5"}>
              <h2 className="font-bold">{tx("Rescue outcomes")}</h2>
              <div className={styles.outcomes}>
                <div
                  className={styles.ring}
                  style={{
                    background: summary.totalDonations
                      ? `conic-gradient(#078367 0 ${success}%,#eea041 ${success}% ${success + expired}%,#569bea 0)`
                      : "#dfeee9",
                  }}
                >
                  <strong>
                    {num(summary.totalDonations)}
                    <small>{tx("posts")}</small>
                  </strong>
                </div>
                <div>
                  {outcomes.map((item) => (
                    <p key={item.label}>
                      <i style={{ background: item.color }} />
                      {tx(item.label)}
                      <b>{num(item.value)}</b>
                    </p>
                  ))}
                </div>
              </div>
              <small>{tx("Success rate uses distributed and expired posts only.")}</small>
            </section>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className={`${styles.panel} p-5`}>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-950">
                <MapPin className="size-4 text-emerald-700" />
                {tx("Area hotspots")}
              </h2>
              <div className="mt-4 space-y-3">
                {query.data.areaHotspots.length === 0 ? (
                  <p className="text-sm text-slate-500">{tx("No donation activity recorded yet.")}</p>
                ) : (
                  query.data.areaHotspots.map((item) => (
                    <div key={item.area} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700">
                        <span className="truncate">{item.area}</span>
                        <span className="shrink-0 tabular-nums text-slate-600">
                          {item.donations} {tx("posts")} · {item.mealsRescued} {tx("meals")}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-600"
                          style={{
                            width: `${Math.max(4, Math.round((item.donations / maxAreaDonations) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className={`${styles.panel} p-5`}>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-950">
                <Clock3 className="size-4 text-emerald-700" />
                {tx("Time to complete")}
              </h2>
              <p className="mt-1 text-xs text-slate-500">{tx("Average time per stage")}</p>
              <div className="mt-4 divide-y divide-slate-100">
                {[
                  { label: "NGO reservation", value: query.data.avgStageMinutes?.reservation ?? null },
                  { label: "Rider assignment", value: query.data.avgStageMinutes?.assignment ?? null },
                  { label: "Food pickup", value: query.data.avgStageMinutes?.pickup ?? null },
                  { label: "Delivery to NGO", value: query.data.avgStageMinutes?.delivery ?? null },
                ].map((stage) => (
                  <div key={stage.label} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <span className="font-medium text-slate-700">{tx(stage.label)}</span>
                    <strong className="tabular-nums text-emerald-800">
                      {stage.value !== null ? tx("{0} min", num(stage.value)) : "—"}
                    </strong>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className={`${styles.panel} p-5`}>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-950">
                <Clock3 className="size-4 text-emerald-700" />
                {tx("Peak posting hours (Dhaka time)")}
              </h2>
              <div className="mt-4 grid h-36 grid-cols-24 items-end gap-1">
                {query.data.peakHours.map((bucket) => (
                  <div
                    key={bucket.hour}
                    className="flex h-full flex-col items-center justify-end gap-1"
                    title={`${String(bucket.hour).padStart(2, "0")}:00 — ${bucket.donations} posts (${bucket.meals} meals)`}
                  >
                    <div
                      className={`w-full rounded-t-sm ${bucket.donations > 0 ? "bg-emerald-600" : "bg-slate-200"}`}
                      style={{
                        height: `${bucket.donations > 0 ? Math.max(12, Math.round((bucket.donations / maxHourDonations) * 100)) : 4}%`,
                      }}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-2 flex justify-between text-[10px] font-semibold text-slate-500 tabular-nums">
                <span>00:00</span>
                <span>06:00</span>
                <span>12:00</span>
                <span>18:00</span>
                <span>23:00</span>
              </div>
            </section>

            <section className={`${styles.panel} p-5`}>
              <h2 className="text-base font-bold text-slate-950">
                {tx(days ? "Monthly breakdown" : "Last 6 months trend")}
              </h2>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {query.data.monthlyTrend
                  .filter((m) => !days || m.donations)
                  .map((m) => (
                    <div key={m.month} className="rounded-xl border border-slate-200/80 bg-white/80 p-3">
                      <p className="text-xs font-bold text-slate-700 tabular-nums">{m.month}</p>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-teal-600"
                          style={{
                            width: `${m.mealsRescued > 0 ? Math.max(8, Math.round((m.mealsRescued / maxMonthMeals) * 100)) : 0}%`,
                          }}
                        />
                      </div>
                      <p className="mt-2 text-lg font-extrabold text-emerald-800 tabular-nums">
                        {m.mealsRescued}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {m.distributed} {tx("done")} · {m.expired} {tx("expired")}
                      </p>
                    </div>
                  ))}
              </div>
            </section>
          </div>

          <section className={`${styles.panel} flex flex-wrap items-center justify-between gap-3 p-5`}>
            <div className="space-y-1">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-950">
                <Activity className="size-4 text-emerald-700" />
                {tx("Background expiry warning worker")}
              </h2>
              <p className="text-xs text-slate-600">
                {query.data.scheduler.running ? tx("Scheduler active") : tx("Scheduler idle")}
                {" · "}
                {tx("Total sweeps")}: <strong>{query.data.scheduler.totalRuns}</strong>
                {query.data.scheduler.lastRunAt && (
                  <>
                    {" · "}
                    {tx("Last run")}:{" "}
                    <strong>
                      {new Date(query.data.scheduler.lastRunAt).toLocaleTimeString("en-BD")}
                    </strong>
                  </>
                )}
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              leftIcon={<RefreshCw className="size-4" />}
              disabled={sweeping}
              onClick={() => void runSweepNow()}
            >
              {sweeping ? tx("Checking...") : tx("Run expiry check now")}
            </Button>
          </section>
        </>
      )}
    </div>
  );
}
