"use client";

import { Zap } from "lucide-react";
import { useClock } from "@/lib/hooks/use-clock";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { getUiLocale } from "@/lib/i18n/locale";
import { pickupUrgency } from "@/lib/selectors/donation-selectors";
import { RescueClock } from "@/components/donor/rescue-clock";
import styles from "./pickup-urgency.module.css";

export function PickupUrgency({ cutoff, review = false }: { cutoff: number; review?: boolean }) {
  const now = useClock();
  const tx = useUiText();
  const urgency = now === null ? null : pickupUrgency(cutoff, now);
  const level = urgency?.level ?? "expired";
  const labels = {
    normal: tx("Normal"), soon: tx("Plan soon"), urgent: tx("Urgent"),
    high: tx("Very urgent"), critical: tx("Critical"), expired: tx("Expired"),
  };
  const title = tx("আনুমানিক রেসকিউ জরুরি মাত্রা:");
  const locale = getUiLocale();
  const meter = (
    <div className={styles.meter}>
      <div className={styles.label}>
        <Zap size={15} aria-hidden="true" />
        {review && <span>{title}</span>}
        {urgency && <b>{urgency.score.toLocaleString(locale)}/{(100).toLocaleString(locale)}</b>}
        <span>{now === null ? "…" : labels[level]}</span>
      </div>
      {urgency && (
        <div className={styles.track} role="meter" aria-label={title} aria-valuemin={0}
          aria-valuemax={100} aria-valuenow={urgency.score}>
          <div style={{ width: urgency.score + "%" }} />
        </div>
      )}
      {review && urgency && (
        <p className="mt-2 text-xs leading-relaxed text-slate-600">
          {tx("Urgency rises as the earlier of the pickup window end and the food safety deadline approaches.")}
        </p>
      )}
    </div>
  );
  return (
    <div data-urgency={now === null ? "loading" : level} className={review ? styles.review : styles.compact}>
      {meter}
      {review && Number.isFinite(cutoff) && <RescueClock deadline={new Date(cutoff).toISOString()} compact />}
    </div>
  );
}
