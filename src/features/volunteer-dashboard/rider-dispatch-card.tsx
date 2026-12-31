"use client";
import { PickupUrgency } from "@/components/donation/pickup-urgency";

import { Clock3, MapPin, CircleDot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import Image from "next/image";
import { sampleDonationImage } from "@/lib/sample-donation-images";
import { DemoBadge } from "@/components/ui/demo-badge";
import { formatDurationMinutes, localizeQuantityText } from "@/features/donations/donation-presentation";
import { useClock } from "@/lib/hooks/use-clock";
import { getUiLocale } from "@/lib/i18n/locale";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { pickupDeadline } from "@/lib/pickup-deadline";
import type { AvailableDispatch } from "./volunteer-types";

export function RiderDispatchCard({
  dispatch,
  disabled,
  accepting,
  onAccept,
  selected,
  onPreview,
  route,
}: {
  dispatch: AvailableDispatch;
  selected?: boolean;
  onPreview?: () => void;
  route?: React.ReactNode;
  disabled: boolean;
  accepting: boolean;
  onAccept: (id: string) => Promise<void>;
}) {
  const sample = sampleDonationImage(dispatch.sampleImageId);
  const tx = useUiText();
  const now = useClock();
  const deadline =
    dispatch.safeDeadline && Date.parse(pickupDeadline(dispatch.safeDeadline, dispatch.pickupWindowEnd));
  const remaining =
    now && deadline ? Math.max(0, Math.ceil((deadline - now) / 60000)) : dispatch.expiresInMins;
  const expired = Boolean(now && deadline && deadline <= now);
  const alreadyInMeals = dispatch.quantity === `${dispatch.servings} MEALS`;
  return (
    <Card
      data-selected={selected}
      data-dispatch-id={dispatch.id}
      className="flex min-w-0 flex-col gap-3 p-4 data-[selected=true]:border-emerald-600 data-[selected=true]:bg-emerald-50/90 [overflow-wrap:anywhere] sm:p-5"
    >
      <div>
        {sample && onPreview && (
          <span className="relative float-left mr-3 size-16 overflow-hidden rounded-xl">
            <Image
              src={sample.url}
              unoptimized
              alt={tx("Sample photo")}
              width={68}
              height={68}
              className="size-full object-cover"
            />
            <span className="absolute inset-x-0 bottom-0 bg-slate-950/75 py-0.5 text-center text-[10px] text-white">
              {tx("Sample")}
            </span>
          </span>
        )}
        <h3 className="text-base font-bold text-ink-900">
          {dispatch.foodType} <DemoBadge show={dispatch.isDemo} />
        </h3>
        <p className="mt-1 text-sm text-muted-600">
          {localizeQuantityText(dispatch.quantity)}
          {!alreadyInMeals && (
            <>
              {" "}
              · {dispatch.servings.toLocaleString(getUiLocale())} {tx("declared meals")}
            </>
          )}
        </p>
      </div>
      {onPreview && (
        <button
          type="button"
          aria-pressed={selected}
          disabled={selected && !route}
          onClick={onPreview}
          className="min-h-11 rounded-xl bg-emerald-100/75 px-3 text-left text-sm font-semibold text-emerald-950"
        >
          {dispatch.donorArea} → {dispatch.ngoArea} ·{" "}
          {tx(route ? "Hide route" : selected ? "Route selected" : "View route")}
        </button>
      )}
      {route}
      <dl className="grid gap-3 text-sm leading-snug max-lg:grid-cols-2">
        <div className="relative pl-7 lg:before:absolute before:top-5 before:-bottom-3 before:left-2 lg:before:border-l before:border-dashed before:border-slate-400">
          <dt className="text-xs font-semibold text-[var(--role-ink)]">
            <CircleDot size={17} className="absolute left-0" aria-hidden="true" />
            {tx("Pickup:")}
          </dt>
          <dd className="mt-0.5">
            {dispatch.donorName} · {dispatch.donorArea}
          </dd>
        </div>
        <div className="relative pl-7">
          <dt className="text-xs font-semibold text-[var(--role-ink)]">
            <MapPin size={17} className="absolute left-0" aria-hidden="true" />
            {tx("Deliver to:")}
          </dt>
          <dd className="mt-0.5">
            {dispatch.ngoName} · {dispatch.ngoArea}
          </dd>
        </div>
      </dl>
      {deadline && <PickupUrgency cutoff={deadline} />}
      <p
        className={`mt-auto flex items-center gap-2 text-xs font-semibold ${remaining <= 30 ? "text-rose-800" : "text-muted-600"}`}
      >
        <Clock3 size={16} aria-hidden="true" className="shrink-0" />
        {expired
          ? tx("Pickup time ended")
          : tx("Pickup time left") + " " + formatDurationMinutes(remaining)}
      </p>
      <Button
        type="button"
        fullWidth
        disabled={disabled || expired || accepting}
        onClick={() => void onAccept(dispatch.id)}
      >
        {tx(accepting ? "Assigning…" : "Accept mission")}
      </Button>
    </Card>
  );
}
