import type { ReactNode } from "react";
import styles from "./rescue-coordination.module.css";

export function RescueJourneyLayout({ view = "claim", action, progress, map }: {
  view?: "claim" | "tracking" | "trip" | "handover";
  action: ReactNode;
  progress: ReactNode;
  map: ReactNode;
}) {
  return (
    <div className={styles.journey} data-testid="rescue-journey-layout" data-view={view}>
      <div className={styles.journeyAction}>{action}</div>
      <div className={styles.journeyProgress}>{progress}</div>
      <div className={styles.journeyMap}>{map}</div>
    </div>
  );
}
