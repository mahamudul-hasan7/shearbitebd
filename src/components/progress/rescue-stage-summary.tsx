"use client";

import { buildRescueProgress, type RescueProgressInput } from "@/lib/rescue-progress";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { JourneyRail } from "./journey-rail";
import styles from "./rescue-stage-summary.module.css";

export function RescueStageSummary({ input, label, stale = false }: { stale?: boolean; input: Omit<RescueProgressInput, "scope">; label?: string }) {
  const tx = useUiText();
  const { language } = useLanguage();
  const model = buildRescueProgress(input);
  const number = (value: number) => value.toLocaleString(language === "bn" ? "bn-BD" : "en-BD");

  return (
    <div className={styles.root} data-testid="rescue-stage-summary" data-phase={model.steps[model.index].id} data-state={model.state} data-stale={stale}>
      <div className={styles.title} aria-live="polite" aria-atomic="true">
        <strong>{label && <span className="hidden lg:inline">{label} · </span>}{tx(model.title)}</strong>
        <span>{tx("Step {0} of {1}", number(model.currentStep), number(model.steps.length))}</span>
      </div>
      <JourneyRail model={model} small moving={!stale && model.state === "active"} />
    </div>
  );
}
