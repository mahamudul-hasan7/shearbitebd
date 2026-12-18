"use client";

import { Clock3, MapPin, CircleDot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DemoBadge } from "@/components/ui/demo-badge";
import { formatDurationMinutes, localizeQuantityText } from "@/features/donations/donation-presentation";
import { useClock } from "@/lib/hooks/use-clock";
import { getUiLocale } from "@/lib/i18n/locale";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { pickupDeadline } from "@/lib/pickup-deadline";
import type { AvailableDispatch } from "./volunteer-types";

export function RiderDispatchCard({ dispatch, disabled, accepting, onAccept }: {
  dispatch: AvailableDispatch;
  disabled: boolean;
  accepting: boolean;
  onAccept: (id: string) => Promise<void>;
}) {
  const tx = useUiText();
  const now = useClock();
  const deadline = dispatch.safeDeadline && Date.parse(pickupDeadline(dispatch.safeDeadline, dispatch.pickupWindowEnd));
  const remaining = now && deadline
    ? Math.max(0, Math.ceil((deadline - now) / 60000))
    : dispatch.expiresInMins;
  const expired = Boolean(now && deadline && deadline <= now);
  const alreadyInMeals = dispatch.quantity === `${dispatch.servings} MEALS`;
  return (
    <Card data-dispatch-id={dispatch.id} className="flex flex-col gap-3 p-4 [overflow-wrap:anywhere] sm:p-5">
      <div>
        <h3 className="text-base font-bold text-ink-900">{dispatch.foodType} <DemoBadge show={dispatch.isDemo} /></h3>
        <p className="mt-1 text-sm text-muted-600">
          {localizeQuantityText(dispatch.quantity)}
          {!alreadyInMeals && <> · {dispatch.servings.toLocaleString(getUiLocale())} {tx("declared meals")}</>}
        </p>
      </div>
      <dl className="grid gap-3 text-sm leading-snug">
        <div className="relative pl-7 before:absolute before:top-5 before:-bottom-3 before:left-2 before:border-l before:border-dashed before:border-slate-400">
          <dt className="text-xs font-semibold text-[var(--role-ink)]">
            <CircleDot size={17} className="absolute left-0" aria-hidden="true" />{tx("Pickup:")}
          </dt>
          <dd className="mt-0.5">{dispatch.donorName} · {dispatch.donorArea}</dd>
        </div>
        <div className="relative pl-7">
          <dt className="text-xs font-semibold text-[var(--role-ink)]">
            <MapPin size={17} className="absolute left-0" aria-hidden="true" />{tx("Deliver to:")}
          </dt>
          <dd className="mt-0.5">{dispatch.ngoName} · {dispatch.ngoArea}</dd>
        </div>
      </dl>
      <p className={`mt-auto flex items-center gap-2 text-xs font-semibold ${remaining <= 45 ? "text-rose-800" : "text-muted-600"}`}>
        <Clock3 size={16} aria-hidden="true" className="shrink-0" />
        {expired ? tx("Pickup time ended") : tx("Pickup time left") + " " + formatDurationMinutes(remaining)}
      </p>
      <Button type="button" fullWidth disabled={disabled || expired || accepting} onClick={() => void onAccept(dispatch.id)}>
        {tx(accepting ? "Assigning…" : "Accept mission")}
      </Button>
    </Card>
  );
}
