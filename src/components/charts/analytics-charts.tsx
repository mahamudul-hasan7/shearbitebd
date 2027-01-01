"use client";

import { GlideTabs } from "@/components/motion/glide-tabs";
import { useId, useState, useSyncExternalStore } from "react";
import { BarChart3, TrendingUp } from "lucide-react";
import { getUiLocale } from "@/lib/i18n/locale";
import { useUiText } from "@/lib/i18n/use-ui-text";

const compactQuery = "(max-width: 767px)";

function subscribeToWidth(update: () => void) {
  const media = window.matchMedia(compactQuery);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

export interface TrendChartPoint {
  label: string;
  primary: number;
  secondary?: number;
}

export function AnalyticsTrendChart({
  points,
  primaryLabel,
  secondaryLabel,
  unitLabel,
  ariaLabel,
  emptyMessage = "No activity recorded in this period.",
  defaultMode = "area",
  primaryColor = "#059669",
  secondaryColor = "#0284c7",
}: {
  points: TrendChartPoint[];
  primaryLabel: string;
  secondaryLabel?: string;
  unitLabel?: string;
  ariaLabel: string;
  emptyMessage?: string;
  defaultMode?: "area" | "bar";
  primaryColor?: string;
  secondaryColor?: string;
}) {
  const tx = useUiText();
  const locale = getUiLocale();
  const compact = useSyncExternalStore(
    subscribeToWidth,
    () => window.matchMedia(compactQuery).matches,
    () => false,
  );
  const gradientId = useId();
  const [mode, setMode] = useState<"area" | "bar">(defaultMode);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (points.length === 0) {
    return <p className="p-6 text-center text-sm text-muted-600">{tx(emptyMessage)}</p>;
  }

  const width = compact ? 360 : 580;
  const height = 228;
  const padLeft = 42;
  const padRight = compact ? 32 : 22;
  const padTop = 26;
  const padBottom = 34;
  const chartWidth = width - padLeft - padRight;
  const chartHeight = height - padTop - padBottom;

  const maxValue = Math.max(
    1,
    ...points.map((point) => Math.max(point.primary, point.secondary ?? 0)),
  );

  const selectedIndex = activeIndex !== null && activeIndex < points.length ? activeIndex : points.length - 1;
  const active = points[selectedIndex];
  const hasSecondary = Boolean(secondaryLabel) && points.some((p) => p.secondary !== undefined);

  const stepEvery = compact ? Math.ceil(points.length / 4) : points.length > 9 ? Math.ceil(points.length / 7) : 1;
  const showTick = (index: number) => {
    const remaining = points.length - 1 - index;
    return remaining === 0 || (index % stepEvery === 0 && (!compact || remaining >= stepEvery));
  };
  const slotWidth = chartWidth / Math.max(1, points.length);

  const coords = points.map((point, index) => {
    const x =
      mode === "bar"
        ? padLeft + slotWidth * index + slotWidth / 2
        : points.length === 1
          ? padLeft + chartWidth / 2
          : padLeft + (index * chartWidth) / (points.length - 1);
    const yPrimary = height - padBottom - (point.primary / maxValue) * chartHeight;
    const ySecondary =
      point.secondary !== undefined
        ? height - padBottom - (point.secondary / maxValue) * chartHeight
        : undefined;
    return { x, yPrimary, ySecondary, ...point };
  });

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.yPrimary.toFixed(1)}`)
    .join(" ");
  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${height - padBottom} L ${coords[0].x.toFixed(1)} ${height - padBottom} Z`
      : "";
  const secondaryPath = hasSecondary
    ? coords
        .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${(pt.ySecondary ?? height - padBottom).toFixed(1)}`)
        .join(" ")
    : "";

  const fmt = (value: number) => value.toLocaleString(locale);

  return (
    <div className="space-y-3" role="img" aria-label={tx(ariaLabel)}>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/70 bg-emerald-50/75 px-3.5 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold text-emerald-950">
          <span>
            {active.label}:{" "}
            <span className="inline-flex items-center gap-1">
              <span className="inline-block size-2 rounded-full" style={{ backgroundColor: primaryColor }} aria-hidden="true" />
              {tx(primaryLabel)} <strong>{fmt(active.primary)}</strong>
              {unitLabel ? ` ${tx(unitLabel)}` : ""}
            </span>
          </span>
          {hasSecondary && active.secondary !== undefined && secondaryLabel && (
            <span className="inline-flex items-center gap-1 text-sky-900">
              <span className="inline-block size-2 rounded-full" style={{ backgroundColor: secondaryColor }} aria-hidden="true" />
              {tx(secondaryLabel)} <strong>{fmt(active.secondary)}</strong>
            </span>
          )}
        </div>
        <GlideTabs tone="chart" className="inline-flex rounded-lg border border-emerald-200 bg-white/90 p-0.5">
          <button
            type="button"
            onClick={() => setMode("area")}
            aria-pressed={mode === "area"}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 max-md:min-h-[55px] text-[11px] font-bold transition ${
              mode === "area" ? "bg-emerald-600 text-white" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <TrendingUp className="size-3" />
            {tx("Trend")}
          </button>
          <button
            type="button"
            onClick={() => setMode("bar")}
            aria-pressed={mode === "bar"}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 max-md:min-h-[55px] text-[11px] font-bold transition ${
              mode === "bar" ? "bg-emerald-600 text-white" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <BarChart3 className="size-3" />
            {tx("Bars")}
          </button>
        </GlideTabs>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="h-56 w-full overflow-visible select-none">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={primaryColor} stopOpacity="0.32" />
            <stop offset="100%" stopColor={primaryColor} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = height - padBottom - ratio * chartHeight;
          const tickVal = Math.round(maxValue * ratio);
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke={ratio === 0 ? "#cbd5e1" : "#e2e8f0"}
                strokeDasharray={ratio === 0 ? undefined : "4 4"}
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fill="#64748b"
                fontSize={compact ? 14 : 10}
                fontWeight="600"
              >
                {fmt(tickVal)}
              </text>
            </g>
          );
        })}

        {mode === "area" ? (
          <>
            {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
            {coords.length > 1 && (
              <path
                d={linePath}
                fill="none"
                stroke={primaryColor}
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {hasSecondary && coords.length > 1 && (
              <path
                d={secondaryPath}
                fill="none"
                stroke={secondaryColor}
                strokeWidth="2.5"
                strokeDasharray="5 4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {coords.map((pt, index) => {
              const isSelected = index === selectedIndex;
              return (
                <g
                  key={`${pt.label}-${index}`}
                  className="cursor-pointer outline-none"
                  tabIndex={0}
                  onMouseEnter={() => setActiveIndex(index)}
                  onFocus={() => setActiveIndex(index)}
                  onClick={() => setActiveIndex(index)}
                >
                  <circle cx={pt.x} cy={pt.yPrimary} r={14} fill="transparent" />
                  <circle
                    cx={pt.x}
                    cy={pt.yPrimary}
                    r={isSelected ? 6.5 : 4.5}
                    fill={isSelected ? "#047857" : primaryColor}
                    stroke="#ffffff"
                    strokeWidth="2.5"
                  />
                  {hasSecondary && pt.ySecondary !== undefined && (
                    <circle
                      cx={pt.x}
                      cy={pt.ySecondary}
                      r={isSelected ? 5 : 3.5}
                      fill={secondaryColor}
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                  )}
                  {(isSelected || points.length <= 7) && (
                    <text
                      x={pt.x}
                      y={Math.max(12, pt.yPrimary - 10)}
                      textAnchor="middle"
                      fill="#065f46"
                      fontSize={compact ? 14 : 10.5}
                      fontWeight="700"
                    >
                      {fmt(pt.primary)}
                    </text>
                  )}
                  {showTick(index) && (
                    <text
                      x={pt.x}
                      y={height - 10}
                      textAnchor="middle"
                      fill={isSelected ? "#0f172a" : "#64748b"}
                      fontSize={compact ? 14 : 10.5}
                      fontWeight={isSelected ? "700" : "600"}
                    >
                      {pt.label}
                    </text>
                  )}
                </g>
              );
            })}
          </>
        ) : (
          coords.map((pt, index) => {
            const isSelected = index === selectedIndex;
            const pairGap = hasSecondary ? 3 : 0;
            const singleBarW = hasSecondary
              ? Math.min(18, Math.max(6, (slotWidth - 10) / 2))
              : Math.min(28, Math.max(10, slotWidth - 10));
            const h1 = Math.max(pt.primary > 0 ? 3 : 0, (pt.primary / maxValue) * chartHeight);
            const h2 =
              pt.secondary !== undefined
                ? Math.max(pt.secondary > 0 ? 3 : 0, (pt.secondary / maxValue) * chartHeight)
                : 0;
            const x1 = hasSecondary ? pt.x - singleBarW - pairGap / 2 : pt.x - singleBarW / 2;
            const x2 = pt.x + pairGap / 2;
            const baseY = height - padBottom;
            return (
              <g
                key={`${pt.label}-${index}`}
                className="cursor-pointer outline-none"
                tabIndex={0}
                onMouseEnter={() => setActiveIndex(index)}
                onFocus={() => setActiveIndex(index)}
                onClick={() => setActiveIndex(index)}
              >
                <rect
                  x={padLeft + slotWidth * index}
                  y={padTop}
                  width={slotWidth}
                  height={chartHeight}
                  fill={isSelected ? "rgba(16,185,129,0.06)" : "transparent"}
                  rx={6}
                />
                <rect
                  x={x1}
                  y={baseY - h1}
                  width={singleBarW}
                  height={h1}
                  rx={4}
                  fill={isSelected ? "#047857" : primaryColor}
                />
                {hasSecondary && (
                  <rect
                    x={x2}
                    y={baseY - h2}
                    width={singleBarW}
                    height={h2}
                    rx={4}
                    fill={secondaryColor}
                  />
                )}
                {showTick(index) && (
                  <text
                    x={pt.x}
                    y={height - 10}
                    textAnchor="middle"
                    fill={isSelected ? "#0f172a" : "#64748b"}
                    fontSize={compact ? 14 : 10.5}
                    fontWeight={isSelected ? "700" : "600"}
                  >
                    {pt.label}
                  </text>
                )}
              </g>
            );
          })
        )}
      </svg>
    </div>
  );
}

export function HorizontalComparisonChart({
  items,
  unitLabel,
  emptyMessage = "No breakdown data available yet.",
  accentColorClass = "from-emerald-500 to-teal-500",
}: {
  items: Array<{ label: string; value: number; subtitle?: string }>;
  unitLabel?: string;
  emptyMessage?: string;
  accentColorClass?: string;
}) {
  const tx = useUiText();
  const locale = getUiLocale();

  if (items.length === 0) {
    return <p className="p-4 text-center text-sm text-muted-600">{tx(emptyMessage)}</p>;
  }

  const maxValue = Math.max(1, ...items.map((item) => item.value));

  return (
    <div className="grid gap-3">
      {items.map((item) => {
        const pct = item.value > 0 ? Math.max(6, Math.round((item.value / maxValue) * 100)) : 0;
        return (
          <div key={item.label} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="truncate font-bold text-ink-900">{item.label}</span>
              <span className="shrink-0 font-bold tabular-nums text-emerald-900">
                {item.value.toLocaleString(locale)}
                {unitLabel ? ` ${tx(unitLabel)}` : ""}
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-slate-200/80">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${accentColorClass}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            {item.subtitle && <p className="text-[11px] text-muted-600">{item.subtitle}</p>}
          </div>
        );
      })}
    </div>
  );
}
