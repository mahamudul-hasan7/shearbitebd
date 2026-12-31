"use client";
import { useUiText } from "@/lib/i18n/use-ui-text";

import { CheckCircle2, Clock3 } from "lucide-react";
import { useClock } from "@/lib/hooks/use-clock";
import { DonationStatus } from "@/lib/constants/statuses";
import { getRescueTimeRemaining } from "@/lib/selectors/donation-selectors";
import { useLanguage } from "@/lib/i18n/language-context";
import { cn } from "@/lib/utils";

function formatDuration(seconds: number, bn: boolean) {
  const label = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, "0")).join(":");
  return bn ? label.replace(/\d/g, digit => "০১২৩৪৫৬৭৮৯"[Number(digit)]) : label;
}

/** Inline dashboard timer. Callers stop displaying it at handover. */
export function RescueTimer({ deadline }: { deadline: string }) {
  const now = useClock();
  const tx = useUiText();
  const bn = useLanguage().language === "bn";
  const seconds = now === null ? undefined : Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000));
  return <span role="timer" aria-live="off" className="tabular-nums font-semibold">
    {seconds === undefined ? "--:--:--" : seconds ? formatDuration(seconds, bn) : tx("সময় শেষ")}
  </span>;
}

const PICKUP_PENDING = new Set<DonationStatus>([
  DonationStatus.PUBLISHED, DonationStatus.AVAILABLE, DonationStatus.RESERVED, DonationStatus.ASSIGNED,
]);
const CLOSED_COPY: Partial<Record<DonationStatus, [string, string]>> = {
  DISTRIBUTED: ["Distribution complete", "The NGO has completed distribution. This rescue countdown has stopped."],
  PICKED_UP: ["Pickup complete", "The rider has collected this food. Follow the saved delivery checkpoints."],
  DELIVERED: ["Delivered to NGO", "The food has reached the NGO. Distribution is still pending."],
  CANCELLED: ["Donation cancelled", "This rescue is closed. The countdown has stopped."],
  EXPIRED: ["Pickup time ended", "The declared pickup deadline has passed."],
  DISPUTED: ["Rescue under review", "Follow the saved status while the incident is reviewed."],
  DRAFT: ["Draft donation", "The countdown starts after this donation is published."],
};

export function RescueClock({ deadline, compact = false, status }: { deadline: string; compact?: boolean; status?: DonationStatus }) {
  const tx = useUiText();
  if (!status || PICKUP_PENDING.has(status)) return <PickupCountdown deadline={deadline} compact={compact} awaitingClaim={status === DonationStatus.AVAILABLE || status === DonationStatus.PUBLISHED} />;
  const [title, description] = CLOSED_COPY[status] ?? [status, "This rescue is closed. The countdown has stopped."];
  const completed = [DonationStatus.PICKED_UP, DonationStatus.DELIVERED, DonationStatus.DISTRIBUTED].includes(status);
  const Icon = completed ? CheckCircle2 : Clock3;
  return <div data-testid="rescue-clock" data-state={status} className={cn("grid gap-2 rounded-2xl border p-4", completed ? "border-success/20 bg-success-soft text-success-strong" : "border-line bg-canvas text-muted-600")}>
    <p className="flex items-center gap-2 text-sm font-bold"><Icon className="size-4 shrink-0" aria-hidden="true" />{tx(title)}</p>
    <p className="text-xs leading-5">{tx(description)}</p>
  </div>;
}

function PickupCountdown({ deadline, compact, awaitingClaim }: { deadline: string; compact: boolean; awaitingClaim: boolean }) {
  const tx = useUiText();
  const now = useClock() ?? undefined;
  const remaining = now === undefined ? undefined : getRescueTimeRemaining(deadline, now);
  const totalSeconds = Math.ceil((remaining?.milliseconds ?? 0) / 1_000);
  const bn = useLanguage().language === "bn";

  if (compact) return <div data-testid="rescue-clock" data-state={remaining?.isExpired ? "EXPIRED" : "counting"} className="grid min-w-0 gap-1.5">
    <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
      <Clock3 className="size-4 shrink-0 text-slate-500" aria-hidden="true" />
      <span>{tx("Pickup time left")}</span>
      <span role="timer" aria-live="off" aria-label={remaining?.label ?? tx("Loading rescue time")}
        className={cn("ml-auto font-semibold tabular-nums", remaining?.isExpired ? "text-slate-500" : totalSeconds <= 2700 && now !== undefined ? "text-amber-700" : "text-emerald-800")}>
        {now === undefined ? "--:--:--" : remaining?.isExpired ? tx("সময় শেষ") : formatDuration(totalSeconds, bn)}
      </span>
    </div>
    {(!awaitingClaim || remaining?.isExpired) && <p className="text-xs leading-5 text-slate-500">{remaining?.isExpired ? tx("নির্ধারিত পিকআপের সময়সীমা উত্তীর্ণ হয়েছে।") : tx("এই সময়ের মধ্যে ভলান্টিয়ার খাবার সংগ্রহ করবেন।")}</p>}
  </div>;

  return (
    <div data-testid="rescue-clock" data-state={remaining?.isExpired ? "EXPIRED" : "counting"} className={cn("rounded-3xl border p-4", remaining?.isExpired ? "border-muted-400/30 bg-canvas" : "border-danger/15 bg-danger-soft", compact ? "min-w-40" : "sm:min-w-48")}>
      <div className={cn("flex items-center gap-2 text-xs font-black uppercase tracking-[0.16em]", remaining?.isExpired ? "text-muted-600" : "text-danger-strong")}>
        <Clock3 className="size-4" aria-hidden="true" /> {tx("নিরাপদ পিকআপ সময়সীমা")}</div>
      <p role="timer" aria-live="off" aria-label={remaining?.label ?? "Loading rescue time"} className={cn("mt-2 font-black tabular-nums tracking-tight font-mono", compact ? "text-2xl" : "text-3xl sm:text-4xl", remaining?.isExpired ? "text-muted-600" : "text-danger")}>
        {now === undefined ? "--:--:--" : remaining?.isExpired ? tx("সময় শেষ") : formatDuration(totalSeconds, bn)}
      </p>
      <p className="mt-1 text-xs text-muted-600">{remaining?.isExpired ? tx("নির্ধারিত পিকআপের সময়সীমা উত্তীর্ণ হয়েছে।") : tx("এই সময়ের মধ্যে ভলান্টিয়ার খাবার সংগ্রহ করবেন।")}</p>
    </div>
  );
}
