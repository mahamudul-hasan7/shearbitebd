"use client";

import { buildRescueProgress, type RescueProgressInput } from "@/lib/rescue-progress";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import styles from "./rescue-stage-summary.module.css";

export function RescueStageSummary({ input, label }: { input: Omit<RescueProgressInput, "scope">; label?: string }) {
  const tx = useUiText();
  const { language } = useLanguage();
  const model = buildRescueProgress(input);
  const number = (value: number) => value.toLocaleString(language === "bn" ? "bn-BD" : "en-BD");

  return (
    <div className={styles.root} data-testid="rescue-stage-summary" data-phase={model.steps[model.index].id}>
      <div className={styles.title} aria-live="polite" aria-atomic="true">
        <strong>{label && <span className="hidden lg:inline">{label} · </span>}{tx(model.title)}</strong>
        <span>{tx("Step {0} of {1}", number(model.index + 1), number(model.steps.length))}</span>
      </div>
      <div className={styles.track} aria-hidden="true" data-state={model.state}>
        {model.steps.map(step => (
          <span key={step.id} data-done={step.done} data-current={step.current} />
        ))}
      </div>
    </div>
  );
}
