"use client";

import { useEffect, useId, useState } from "react";
import { Lock } from "lucide-react";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { useVolunteerStore } from "./volunteer-store";
import { cn } from "@/lib/utils";

type DutySwitchPlacement = "menu" | "inline" | "header";

export function VolunteerDutySwitch({
  inline = false,
  placement,
}: {
  inline?: boolean;
  placement?: DutySwitchPlacement;
}) {
  const mode: DutySwitchPlacement = placement ?? (inline ? "inline" : "menu");
  const tx = useUiText();
  const labelId = useId();
  const hintId = useId();
  const { dutyStatus, dutyReady, dutySaving, dutyError, dutyHasActiveMission, activeMission, canGoOnDuty, setDutyStatus, refreshDuty } = useVolunteerStore();
  useEffect(() => {
    if (mode === "inline") return; // The dispatch list already syncs duty with each refresh.
    const refresh = () => { void refreshDuty(); };
    refresh();
    window.addEventListener("sharebite:live-update", refresh);
    return () => window.removeEventListener("sharebite:live-update", refresh);
  }, [refreshDuty, mode]);
  const on = dutyReady && dutyStatus === "online";
  const locked = on && dutyHasActiveMission;
  const isHeader = mode === "header";
  const isInline = mode === "inline";
  const lockedText =
    activeMission?.incidentPaused || activeMission?.claimStatus === "DISPUTED"
      ? "Duty stays on while an admin reviews this mission."
      : "Finish your active mission before turning duty off.";
  const statusText = dutySaving
    ? "Saving duty status…"
    : !dutyReady
      ? "Checking duty status…"
      : on
        ? "Duty ON"
        : isInline && canGoOnDuty
          ? "Turn duty ON before accepting a new mission."
          : "Duty OFF";

  const [explainLock, setExplainLock] = useState(false);
  const switchButton = (
    <button
      type="button"
      role="switch"
      aria-labelledby={labelId}
      aria-checked={on}
      aria-describedby={locked ? hintId : undefined}
      aria-busy={dutySaving || !dutyReady}
      title={locked ? tx(lockedText) : undefined}
      aria-disabled={locked || undefined}
      disabled={!dutyReady || dutySaving || !canGoOnDuty || (locked && !isHeader)}
      onClick={() => locked ? setExplainLock(value => !value) : void setDutyStatus(on ? "offline" : "online")}
      className="grid h-11 w-14 shrink-0 place-items-center rounded-xl outline-offset-2 focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span aria-hidden="true" className={cn("relative block h-7 w-12 rounded-full motion-safe:transition-colors", on ? "bg-emerald-600" : "bg-slate-400")}>
        <span className={cn("absolute left-1 top-1 size-5 rounded-full bg-white shadow-sm motion-safe:transition-transform", on && "translate-x-5")} />
      </span>
    </button>
  );

  if (isHeader) {
    return (
      <section
        data-testid="dispatch-duty"
        className={cn(
          "liquid-glass-tile inline-flex max-w-full flex-col items-end rounded-2xl px-2.5 py-1 sm:px-3.5 sm:py-1.5",
          locked && "sm:max-lg:flex-row-reverse sm:max-lg:items-center sm:max-lg:gap-3",
        )}
      >
        <div className="flex items-center gap-2 sm:gap-2.5">
          <div className="min-w-0 text-right sm:text-left">
            <p id={labelId} className="sr-only sm:not-sr-only sm:text-[11px] sm:font-medium sm:leading-none sm:text-muted-600">
              {tx("Duty status")}
            </p>
            <p role="status" className={cn("inline-flex items-center gap-1 text-xs font-bold leading-tight sm:mt-0.5 sm:text-sm", on ? "text-emerald-800" : "text-slate-700")}>
              {locked && <Lock className="size-3 shrink-0" aria-hidden="true" />}
              <span>{tx(statusText)}</span>
            </p>
          </div>
          {switchButton}
        </div>
        {locked && (
          <p id={hintId} className={explainLock ? "mt-1 max-w-48 text-right text-sm leading-snug text-amber-900" : "sr-only"}>
            {tx(lockedText)}
          </p>
        )}
        {dutyReady && !canGoOnDuty && (
          <p className="mt-1 max-w-[200px] text-right text-[11px] text-amber-800 sm:max-w-none">{tx("Admin approval is required to use duty controls.")}</p>
        )}
        {dutyError && (
          <div role="alert" className="mt-1 flex items-center justify-end gap-2 text-xs text-red-800">
            <p>{tx(dutyError)}</p>
            <button type="button" disabled={dutySaving} className="min-h-11 shrink-0 font-semibold underline" onClick={() => void refreshDuty()}>{tx("Retry")}</button>
          </div>
        )}
      </section>
    );
  }

  return (
    <section id={isInline ? "dispatch-duty" : undefined}
      data-testid={isInline ? "dispatch-duty" : "volunteer-duty-switch"}
      className={isInline ? "scroll-mt-48 border-b border-slate-200/80 pb-2" : "liquid-glass-tile rounded-xl p-3"}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p id={labelId} className="text-sm font-semibold text-slate-900">{tx(isInline ? "Duty status" : "Duty ON/OFF")}</p>
          <p role="status" className={cn("mt-1 text-xs", on ? "text-emerald-800" : "text-slate-600")}>
            {tx(statusText)}
          </p>
        </div>
        {switchButton}
      </div>
      {dutyReady && !canGoOnDuty && <p className="mt-2 text-xs text-amber-800">{tx("Admin approval is required to use duty controls.")}</p>}
      {locked && (
        <p id={hintId} className="mt-2 rounded-lg border border-amber-200/80 bg-amber-50/75 px-2.5 py-1.5 text-xs text-amber-900">
          {tx(lockedText)}
        </p>
      )}
      {dutyError && <div role="alert" className="mt-2 text-xs text-red-800">
        <p>{tx(dutyError)}</p>
        <button type="button" disabled={dutySaving} className="min-h-11 font-semibold underline" onClick={() => void refreshDuty()}>{tx("Retry")}</button>
      </div>}
    </section>
  );
}
