import type { CSSProperties } from "react";
import { Ban, Bike, Building2, Check, Clock3, HandHeart, Package, PackageCheck, ShieldAlert, UsersRound } from "lucide-react";
import type { buildRescueProgress } from "@/lib/rescue-progress";
import styles from "./journey-rail.module.css";

export const stepIcons = {
  package: Package, claim: HandHeart, rider: Bike, pickup: PackageCheck, ngo: Building2, people: UsersRound,
};

// Decorative only. The ordered list (or the dashboard summary) carries the accessible status.
export function JourneyRail({ model, moving, scenic = false, small = false, travelling = false }: {
  model: ReturnType<typeof buildRescueProgress>;
  moving: boolean;
  scenic?: boolean;
  small?: boolean;
  travelling?: boolean;
}) {
  const { steps, state, index } = model;
  const stopIcon = state === "cancelled" ? Ban : state === "expired" ? Clock3 : state === "paused" ? ShieldAlert : null;
  const onBike = ["rider", "pickup", "assigned", "en_route_pickup", "at_pickup", "cargo_loaded", "en_route_dropoff", "at_dropoff"].includes(steps[index].id);
  const Marker = stopIcon ?? (state === "complete" ? Check : stepIcons[steps[index].icon]);
  return (
    <div className={styles.rail} data-state={state} data-moving={moving} data-small={small}
      data-scenic={scenic} aria-hidden="true" style={{ "--position": model.position + "%", "--step-count": steps.length } as CSSProperties}>
      {scenic && (
        <div className={styles.scene} data-travelling={travelling && onBike}>
          <JourneyScenery />
          <div className={styles.traveller}>
            {onBike && !stopIcon ? <Courier /> : (
              <div className={styles.pin} key={state}><Marker size={19} strokeWidth={2.25} /></div>
            )}
          </div>
        </div>
      )}
      <div className={styles.line}><div className={styles.fill} /></div>
      {steps.map((step) => {
        const Icon = step.current ? Marker : step.done ? Check : stepIcons[step.icon];
        return <span key={step.id} className={styles.point} data-current={step.current} data-done={step.done}>
          <Icon strokeWidth={step.done ? 2.7 : 1.9} />
        </span>;
      })}
    </div>
  );
}

// Each strip repeats after one viewBox width. The foreground passes faster than the skyline.
const layers = [
  ["clouds", 150], ["buildings", 50], ["landmarks", 24], ["trees", 11], ["verge", 7],
] as const;

// Separate offsets keep the two flocks in loose formation even when motion is paused.
const birds = [
  { y: 23, scale: 1.06, duration: 22, offset: 14.2 },
  { y: 34, scale: .82, duration: 22, offset: 13.05 },
  { y: 17, scale: .72, duration: 22, offset: 12.1 },
  { y: 23, scale: .86, duration: 29, offset: 4.9 },
  { y: 35, scale: .67, duration: 29, offset: 3.6 },
];

function JourneyScenery() {
  return (
    <div className={styles.scenery} data-testid="journey-scenery">
      <svg viewBox="0 0 600 125" preserveAspectRatio="none" fill="none" focusable="false">
        <g transform="translate(0 15)">
          {layers.map(([id, seconds]) => (
            <g key={id} className={styles.layer} data-layer={id} style={{ animationDuration: seconds + "s" }}>
              <use href={`/journey-dhaka.svg#${id}`} />
              <use href={`/journey-dhaka.svg#${id}`} x="600" />
            </g>
          ))}
        </g>
        {birds.map(({ y, scale, duration, offset }, i) => (
          <g key={i} transform={`translate(${Math.round(670 * offset / duration - 35)} 0)`} className={styles.bird} fill={i < 3 ? "#417d74" : "#61988f"}
            style={{ animationDuration: duration + "s", animationDelay: -offset + "s" }}>
            <g transform={`translate(0 ${y}) scale(${scale})`}>
              <g className={styles.glide} style={{ animationDelay: -i * .65 + "s" }}>
                <path className={styles.wings} style={{ animationDelay: -i * .43 + "s" }}
                  d="M0-1Q-5-10-13-6Q-6-7-1 2H1Q6-7 13-6Q5-10 0-1Z" />
                <path d="M-2 0q.5-2.1 3.7-1.2l2.3.8-1.9.6L.3 2.6-2 3.6l.7-2.3Z" />
              </g>
            </g>
          </g>
        ))}
      </svg>
    </div>
  );
}

function Courier() {
  return (
    <svg viewBox="0 0 78 62" fill="none" strokeLinecap="round" strokeLinejoin="round" className={styles.bike}>
      <ellipse cx="39" cy="58" rx="35" ry="2.5" fill="#235a4e" opacity=".17" />
      {[17, 61].map(x => (
        <g key={x}>
          <circle cx={x} cy="45" r="12" fill="#fff" fillOpacity=".8" stroke="#123e38" strokeWidth="3.4" />
          <circle className={styles.wheel} cx={x} cy="45" r="6" stroke="#96beb2" strokeWidth="10" strokeDasharray="1.2 5.08" />
        </g>
      ))}
      <path d="M17 45 30 29 51 29 37 45H17ZM37 45 28 24M61 45 49 22 55 21" stroke="#058362" strokeWidth="3.3" />
      <path d="M23 25h11M49 22l6-1" stroke="#133932" strokeWidth="3.5" />
      <path d="m32 26 12 7-7 11" stroke="#193b46" strokeWidth="6" />
      <path d="M35 45h7" stroke="#102d31" strokeWidth="3.3" />
      <path d="m30 24 6-11q3-5 8-1l4 5-9 12Z" fill="#087958" stroke="#055241" strokeWidth="1.5" />
      <rect x="16" y="7" width="17" height="16" rx="3" fill="#ffb43c" stroke="#945016" strokeWidth="1.5" transform="rotate(8 24 16)" />
      <path d="m23 18-3-4q0-4 4-1 5-2 3 2Z" fill="#fff" />
      <path d="m41 15 6 8 8-2" stroke="#ae5d32" strokeWidth="3.7" />
      <path d="m40 15 4 5" stroke="#1dc38c" strokeWidth="5.5" />
      <circle cx="48" cy="9" r="5" fill="#b66739" />
      <path d="M41 8q2-11 12-4l2 3-14 2Z" fill="#084837" />
    </svg>
  );
}
