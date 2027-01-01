"use client";

import { useId, useState, useSyncExternalStore, type CSSProperties } from "react";
import { ChevronDown, Pause, Play } from "lucide-react";
import { buildRescueProgress, type RescueProgressInput } from "@/lib/rescue-progress";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { useLanguage } from "@/lib/i18n/language-context";
import { JourneyRail, stepIcons } from "./journey-rail";
import styles from "./rescue-progress.module.css";

const motionQuery = "(prefers-reduced-motion: reduce)";
function subscribeToMotion(notify: () => void) {
  const preference = window.matchMedia(motionQuery);
  preference.addEventListener("change", notify);
  return () => preference.removeEventListener("change", notify);
}

const badges = { active: "Ongoing", complete: "Completed", paused: "Under review", cancelled: "Cancelled", expired: "Expired", draft: "Draft" };
const labels: Record<string, [string, string]> = {
  posted: ["Post", "পোস্ট"], claimed: ["Claim", "ক্লেইম"], rider: ["Rider", "রাইডার"],
  pickup: ["Pickup", "সংগ্রহ"], delivery: ["Delivery", "ডেলিভারি"], distributed: ["Share", "বিতরণ"],
  assigned: ["Assigned", "দায়িত্ব"], en_route_pickup: ["To donor", "যাত্রা"], at_pickup: ["At donor", "দাতার কাছে"],
  cargo_loaded: ["Pickup", "সংগ্রহ"], en_route_dropoff: ["To NGO", "এনজিওর পথে"], at_dropoff: ["At NGO", "এনজিওর কাছে"], completed: ["Delivery", "ডেলিভারি"],
};
const upcoming: Record<string, string> = {
  claimed: "NGO claim", rider: "Rider assignment", pickup: "Pickup verification",
  delivery: "Delivery verification", distributed: "Food distribution",
};

type Props = RescueProgressInput & {
  label?: string;
  stale?: boolean;
  compact?: boolean;
  collapsibleSteps?: boolean;
  journey?: boolean;
  footer?: React.ReactNode;
};

export function RescueProgress({ label = "Rescue progress", stale = false, compact = false, collapsibleSteps = false, journey = false, footer, ...input }: Props) {
  const tx = useUiText();
  const { language } = useLanguage();
  const [paused, setPaused] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const stepsId = useId();
  const model = buildRescueProgress(input);
  const { state, steps, index } = model;
  const stopped = state === "paused" || state === "cancelled" || state === "expired";
  const reducedMotion = useSyncExternalStore(
    subscribeToMotion,
    () => window.matchMedia(motionQuery).matches,
    () => true,
  );
  const moving = state === "active" && !stale && !reducedMotion;
  const travelling = input.routeStage === "en_route_pickup" || input.routeStage === "en_route_dropoff";
  const locale = language === "bn" ? "bn-BD" : "en-BD";
  const number = (n: number) => n.toLocaleString(locale);
  const date = new Intl.DateTimeFormat(locale, { timeZone: "Asia/Dhaka", month: "short", day: "numeric" });
  const clock = new Intl.DateTimeFormat(locale, { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", hour12: false });
  const last = input.updatedAt && Number.isFinite(Date.parse(input.updatedAt)) ? new Date(input.updatedAt) : null;
  const canExpand = collapsibleSteps || journey;

  return (
    <section className={styles.root} aria-label={tx(label)} data-expanded={expanded} data-collapsible={canExpand}
      data-compact={compact} data-testid="rescue-progress" data-phase={steps[index].id}
      data-state={state} data-stale={stale} data-motion={moving && !paused ? "running" : "paused"}>
      <div className={styles.heading}>
        <span className={styles.eyebrow}>{tx(model.scope === "rider" ? "Your delivery steps" : "Food rescue journey")}</span>
        <span className={styles.badge}>{tx(stale ? "Updates paused" : badges[state])}</span>
      </div>
      <div className={styles.summary} aria-live="polite" aria-atomic="true">
        <h3>{tx(model.title)}</h3>
        <p>{tx(model.description)}</p>
        {stopped && (
          <div className={styles.reason}>
            <strong>{tx("Stopped at step {0} of {1}: {2}", number(model.currentStep), number(steps.length), tx(model.stoppedAtLabel))}</strong>
            {input.cancellationReason && <span>{tx("Reason: {0}", input.cancellationReason)}</span>}
          </div>
        )}
      </div>
      <JourneyRail
        model={model}
        scenic={journey && !compact}
        selfPickup={input.selfPickup}
        travelling={travelling}
        moving={!paused && !stale && !reducedMotion && (moving || state === "complete")}
      />
      <ol id={stepsId} className={styles.steps} style={{ "--step-count": steps.length } as CSSProperties} aria-label={tx("Confirmed rescue steps")}>
        {steps.map((step) => {
          const Icon = stepIcons[step.icon];
          const stamp = step.timestamp ? new Date(step.timestamp) : null;
          const title = !step.done && !step.current ? upcoming[step.id] ?? step.label : step.label;
          const note = step.current && stopped ? badges[state] : step.done ? "Completed" :
            step.current ? state === "draft" ? "Saved as draft" : "Current step" : "Pending";
          return (
            <li key={step.id} aria-current={step.current ? "step" : undefined} data-step={step.id}
              data-done={step.done} data-current={step.current} data-stopped={(stopped && step.current) || undefined}>
              <Icon className={styles.glyph} size={16} aria-hidden="true" />
              <span className={styles.caption} title={tx(title)}>
                <span aria-hidden="true">{input.selfPickup && step.id==="rider" ? tx("NGO") : labels[step.id][language === "bn" ? 1 : 0]}</span>
                <span className={styles.fullLabel}>{tx(state === "draft" && step.current ? "Draft saved" : title)}</span>
              </span>
              {stamp ? (
                <time dateTime={step.timestamp} title={date.format(stamp) + " · " + clock.format(stamp)}>
                  <span>{date.format(stamp)} · </span>{clock.format(stamp)}
                </time>
              ) : <span className={styles.note}>{tx(note)}</span>}
            </li>
          );
        })}
      </ol>
      <div className={styles.footer}>
        <span className={styles.counter}>
          {state === "complete" ? tx("All {0} steps completed", number(steps.length)) : tx("Step {0} of {1}", number(model.currentStep), number(steps.length))}
        </span>
        {last && <span className={styles.updated}>{tx("Last activity {0}", date.format(last) + " · " + clock.format(last))}</span>}
        {canExpand && (
          <button type="button" className={styles.toggle} aria-expanded={expanded} aria-controls={stepsId}
            onClick={() => setExpanded(value => !value)}>
            {tx(expanded ? "Hide extra checkpoints" : "Show all checkpoints")}<ChevronDown size={15} aria-hidden="true" />
          </button>
        )}
        {moving && (
          <button type="button" className={styles.motion} data-squash="" aria-pressed={paused}
            title={tx(paused ? "Play animation" : "Pause animation")}
            aria-label={tx(paused ? "Play animation" : "Pause animation")} onClick={() => setPaused(value => !value)}>
            {paused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
          </button>
        )}
      </div>
      {footer}
      {stale && <p className={styles.stale} role="status">{tx("Showing the last saved progress. Refresh to reconnect.")}</p>}
    </section>
  );
}
