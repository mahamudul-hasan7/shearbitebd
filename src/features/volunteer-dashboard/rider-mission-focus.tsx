"use client";
import { useLanguage } from "@/lib/i18n/language-context";
import { navigationUrl } from "@/lib/locations";
import { missionDeadline } from "@/lib/pickup-deadline";
import { RescueLocationMap } from "@/components/maps/rescue-location-map";
import { Bike, MapPin, Phone, Flag, Clock3, Navigation } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button, ButtonLink } from "@/components/ui/button";
import { RescueTimer } from "@/components/donor/rescue-clock";
import { RescueStageSummary } from "@/components/progress/rescue-stage-summary";
import { rescueNextStep } from "@/lib/rescue-next-step";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { ROUTES } from "@/lib/routes";
import type { VolunteerMission } from "./volunteer-types";
import styles from "./rider-mobile.module.css";

export function RiderMissionFocus({
  mission,
  stale,
  expired,
  onDismiss,
}: {
  mission?: VolunteerMission | null;
  stale: boolean;
  expired: boolean;
  onDismiss: () => void;
}) {
  const tx = useUiText();
  const bn = useLanguage().language === "bn";
  if (!mission) return null;
  const status = mission.claimStatus || "ASSIGNED";
  const model = rescueNextStep({
    role: "volunteer",
    status,
    routeStage: mission.currentStage,
    expired,
  });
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
  } else if (
    model.action === "en_route_dropoff" ||
    model.action === "at_dropoff"
  ) {
    label = "Open delivery mission";
  } else if (model.action) {
    label = "Open pickup mission";
  }
  if (!completed && !expired && !stale) {
    const delivering = status === "PICKED_UP";
    const phone = delivering ? mission.ngoPhone : mission.donorPhone;
    const pin = delivering
      ? mission.dropoffCoordinates
      : mission.pickupCoordinates;
    const by = new Date(missionDeadline(mission)).toLocaleTimeString(
      bn ? "bn-BD" : "en-BD",
      { timeZone: "Asia/Dhaka", hour: "numeric", minute: "2-digit" },
    );
    const meals = mission.servings.toLocaleString(bn ? "bn-BD" : "en-BD");
    return (
      <section
        id="active-mission"
        data-testid="rider-mission-focus"
        className={styles.missionMap}
      >
        {(mission.pickupCoordinates || mission.dropoffCoordinates) && (
          <div className={styles.routeMap}>
            <RescueLocationMap
              overview
              pickup={mission.pickupCoordinates}
              delivery={mission.dropoffCoordinates}
              pickupLabel={mission.donorName}
              deliveryLabel={mission.ngoName}
              routeStage={mission.currentStage}
              liveRiderCoordinates={mission.riderCoordinates}
              riderLocationAt={mission.riderLocationAt}
              riderLocationSharing={mission.riderLocationSharing}
            />
          </div>
        )}
        <article className={styles.missionSheet}>
          <div className={styles.missionTag}>
            <Bike size={17} />
            {bn ? "চলমান মিশন" : "Current mission"}
          </div>
          <h2>
            {bn
              ? meals +
                (delivering
                  ? " বেলার খাবার পৌঁছে দিন"
                  : " বেলার খাবার সংগ্রহ করুন")
              : (delivering ? "Deliver " : "Collect ") + meals + " meals"}
          </h2>
          <div className={styles.missionDeadline}>
            <Clock3 size={16} />
            {delivering
              ? bn
                ? "পৌঁছানোর সময়"
                : "Deliver by"
              : bn
                ? "সংগ্রহের সময়"
                : "Pickup by"}{" "}
            {by}
            <span aria-hidden="true">·</span>
            <RescueTimer deadline={missionDeadline(mission)} />
          </div>
          <div className={styles.stops}>
            <div>
              <MapPin size={18} />
              <span>
                <small>{bn ? "সংগ্রহ" : "Pickup"}</small>
                <b>{mission.donorName}</b>
              </span>
            </div>
            <div>
              <Flag size={18} />
              <span>
                <small>{bn ? "গন্তব্য" : "Drop-off"}</small>
                <b>{mission.ngoName}</b>
              </span>
            </div>
          </div>
          <div className={styles.tools}>
            {phone && (
              <a href={"tel:" + phone}>
                <Phone size={15} />
                {delivering
                  ? bn
                    ? "এনজিওকে কল"
                    : "Call NGO"
                  : bn
                    ? "ডোনারকে কল"
                    : "Call donor"}
              </a>
            )}
            {pin && (
              <a
                href={navigationUrl(pin)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Navigation size={15} />
                {bn ? "পথ দেখুন" : "Navigate"}
              </a>
            )}
          </div>
          <ButtonLink href={href} fullWidth leftIcon={<Navigation size={16} />}>
            {tx(label)}
          </ButtonLink>
          <a
            href={ROUTES.volunteer.reportIssue(mission.id)}
            className="flex min-h-10 items-center justify-center text-xs font-bold text-emerald-800 underline"
          >
            {bn ? "সমস্যা জানান" : "Report an issue"}
          </a>
          <p className="truncate text-xs text-slate-600">{mission.foodTitle}</p>
          <RescueStageSummary
            input={{
              status,
              routeStage: mission.currentStage,
              assignedAt: mission.assignedAt,
              pickedUpAt: mission.pickedUpAt,
            }}
          />
        </article>
      </section>
    );
  }
  return (
    <Card
      id="active-mission"
      data-testid="rider-mission-focus"
      className={styles.focus}
    >
      <h2 title={mission.foodTitle}>
        {mission.foodTitle}
      </h2>
      <p className={styles.route}>
        {mission.donorName} → {mission.ngoName}
      </p>
      <RescueStageSummary
        stale={stale || expired}
        label={tx("Overall food journey")}
        input={{
          status,
          routeStage: mission.currentStage,
          assignedAt: mission.assignedAt,
          pickedUpAt: mission.pickedUpAt,
          deliveredAt: mission.deliveredAt,
        }}
      />
      {model.tone === "warning" && (
        <span className={styles.warning}>{tx(model.title)}</span>
      )}
      {stale && (
        <p role="status">
          {tx("Updates are paused. Refresh before continuing.")}
        </p>
      )}
      <ButtonLink href={href} leftIcon={<Navigation size={16} />}>
        {tx(label)}
      </ButtonLink>
      {completed && (
        <Button
          type="button"
          variant="outline"
          onClick={onDismiss}
          className="mt-2 w-full"
        >
          {tx("সম্পন্ন কার্ড লুকান")}
        </Button>
      )}
    </Card>
  );
}
