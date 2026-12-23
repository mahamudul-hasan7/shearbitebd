"use client";
import { DemoBadge } from "@/components/ui/demo-badge";
import { Navigation } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button, ButtonLink } from "@/components/ui/button";
import { RescueStageSummary } from "@/components/progress/rescue-stage-summary";
import { rescueNextStep } from "@/lib/rescue-next-step";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { ROUTES } from "@/lib/routes";
import type { VolunteerMission } from "./volunteer-types";
import styles from "./rider-mobile.module.css";

export function RiderMissionFocus({ mission, stale, expired, onDismiss }: { mission?: VolunteerMission | null; stale: boolean; expired: boolean; onDismiss: () => void }) {
  const tx = useUiText();
  if (!mission) return null;
  const status = mission.claimStatus || "ASSIGNED";
  const model = rescueNextStep({ role: "volunteer", status, routeStage: mission.currentStage, expired });
  const completed = mission.currentStage === "completed";
  let href: string = ROUTES.volunteer.mission(mission.id);
  let label = "View mission details";
  if (model.action === "REPORT_ISSUE") {
    href = ROUTES.volunteer.reportIssue(mission.id);
    label = "Report an issue / history";
  } else if (completed) {
    href = ROUTES.volunteer.history;
    label = "View mission history";
  } else if (model.action === "PICKUP_CODE") {
    label = "Open pickup handover";
  } else if (model.action === "DELIVERY_CODE") {
    label = "Open delivery handover";
  } else if (model.action === "en_route_dropoff" || model.action === "at_dropoff") {
    label = "Open delivery mission";
  } else if (model.action) {
    label = "Open pickup mission";
  }
  return <Card id="active-mission" data-testid="rider-mission-focus" className={styles.focus}>
    <h2 title={mission.foodTitle}>{mission.foodTitle}<DemoBadge show={mission.isDemo} /></h2>
    <p className={styles.route}>{mission.donorName} → {mission.ngoName}</p>
    <RescueStageSummary stale={stale || expired} label={tx("Overall food journey")} input={{
      status, routeStage: mission.currentStage, assignedAt: mission.assignedAt,
      pickedUpAt: mission.pickedUpAt, deliveredAt: mission.deliveredAt,
    }} />
    {model.tone === "warning" && <span className={styles.warning}>{tx(model.title)}</span>}
    {stale && <p role="status">{tx("Updates are paused. Refresh before continuing.")}</p>}
    <ButtonLink href={href} leftIcon={<Navigation size={16} />}>
      {tx(label)}
    </ButtonLink>
    {completed && <Button type="button" variant="outline" onClick={onDismiss} className="mt-2 w-full">{tx("সম্পন্ন কার্ড লুকান")}</Button>}
  </Card>;
}
