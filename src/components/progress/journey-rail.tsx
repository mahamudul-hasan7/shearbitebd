"use client";

import { useEffect, useId, useRef, type CSSProperties } from "react";
import { Ban, Bike, Building2, Check, Clock3, HandHeart, Package, PackageCheck, ShieldAlert, UsersRound } from "lucide-react";
import type { buildRescueProgress } from "@/lib/rescue-progress";
import styles from "./journey-rail.module.css";

export const stepIcons = {
  package: Package, claim: HandHeart, rider: Bike, pickup: PackageCheck, ngo: Building2, people: UsersRound,
};

const SCENERY_RATES = [
  ["clouds", 4],
  ["buildings", 12],
  ["landmarks", 25],
  ["trees", 56],
  ["verge", 89],
] as const;

const FLOCK = [
  { x: 397, y: 23, scale: 1.07, speed: 30, phase: 0, fill: "#417d74" },
  { x: 363, y: 35, scale: 0.82, speed: 30, phase: 0.55, fill: "#417d74" },
  { x: 337, y: 18, scale: 0.7, speed: 30, phase: 1.3, fill: "#417d74" },
  { x: 77, y: 24, scale: 0.83, speed: 23, phase: 1.89, fill: "#61988f" },
  { x: 45, y: 36, scale: 0.63, speed: 23, phase: 0.98, fill: "#61988f" },
] as const;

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
  const isTravelling = travelling && onBike && !stopIcon;
  const isRidingActive = moving && state === "active" && isTravelling;
  const showDashedRoute = state === "active" && index < steps.length - 1 && (onBike || steps[index].id === "claimed");
  const stepSpan = steps.length > 1 ? 100 / (steps.length - 1) : 0;
  // During active travel on the 6-step donor/NGO rail, position the decorative bike midway toward the next milestone.
  const vehiclePosition = model.scope !== "rider" && isTravelling && index < steps.length - 1
    ? Math.min(100, model.position + stepSpan * 0.46)
    : model.position;
  const routeWidth = Math.max(0, Math.min(stepSpan, 100 - model.position));

  return (
    <div
      className={styles.rail}
      data-state={state}
      data-moving={moving}
      data-small={small}
      data-scenic={scenic}
      aria-hidden="true"
      style={{
        "--position": model.position + "%",
        "--vehicle-position": vehiclePosition + "%",
        "--route-width": routeWidth + "%",
        "--step-count": steps.length,
      } as CSSProperties}
    >
      {scenic && (
        <JourneyScene
          activeRide={isRidingActive}
          showBike={onBike && !stopIcon}
          showWind={isRidingActive}
          markerKey={`${state}-${steps[index].id}`}
          Marker={Marker}
        />
      )}
      <div className={styles.line}>
        <div className={styles.fill} />
        {showDashedRoute && <div className={styles.route} data-testid="journey-route-dashed" />}
      </div>
      {steps.map((step) => {
        const Icon = step.current ? Marker : step.done ? Check : stepIcons[step.icon];
        return (
          <span key={step.id} className={styles.point} data-current={step.current} data-done={step.done}>
            <Icon strokeWidth={step.done ? 2.7 : 1.9} />
          </span>
        );
      })}
    </div>
  );
}

function JourneyScene({
  activeRide,
  showBike,
  showWind,
  markerKey,
  Marker,
}: {
  activeRide: boolean;
  showBike: boolean;
  showWind: boolean;
  markerKey: string;
  Marker: typeof Check;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const hazeId = `haze-${uid}`;
  const rimId = `rim-${uid}`;

  const sceneRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const sunRef = useRef<SVGEllipseElement>(null);
  const layerRefs = useRef<(SVGGElement | null)[]>([]);
  const birdRefs = useRef<(SVGGElement | null)[]>([]);
  const wingRefs = useRef<(SVGPathElement | null)[]>([]);
  const frontWheelRef = useRef<SVGUseElement>(null);
  const backWheelRef = useRef<SVGUseElement>(null);
  const upperRef = useRef<SVGGElement>(null);
  const windRef = useRef<SVGGElement>(null);
  const pedalsRef = useRef<SVGPathElement>(null);
  const leg0Ref = useRef<SVGPathElement>(null);
  const leg1Ref = useRef<SVGPathElement>(null);
  const shoe0Ref = useRef<SVGPathElement>(null);
  const shoe1Ref = useRef<SVGPathElement>(null);
  const clockRef = useRef(0);

  // Keep the sun circular as the skyline stretches across desktop and mobile widths.
  useEffect(() => {
    const svg = svgRef.current;
    const sun = sunRef.current;
    if (!svg || !sun || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width || !height) return;
      const radius = Math.min(22, Math.max(11, height * 0.145));
      sun.setAttribute("rx", String((radius * 600) / width));
      sun.setAttribute("ry", String((radius * 125) / height));
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  // Exact 1:1 requestAnimationFrame parallax, wing-morphing birds, road lane, and IK pedaling engine.
  useEffect(() => {
    const paint = (t: number) => {
      SCENERY_RATES.forEach(([, rate], i) => {
        const layer = layerRefs.current[i];
        if (layer) layer.setAttribute("transform", `translate(${(-(t * rate % 600)).toFixed(3)} 15)`);
      });

      FLOCK.forEach((cfg, i) => {
        const bird = birdRefs.current[i];
        const wings = wingRefs.current[i];
        if (!bird || !wings) return;
        const cycle = (t * 0.33 + cfg.phase) % 1;
        const effort = cycle < 0.7 ? Math.sin((Math.PI * cycle) / 0.7) ** 0.55 : 0;
        const stroke = Math.cos((cycle / 0.7) * Math.PI * 8) * effort;
        const reach = (13 - 2.25 * stroke * stroke).toFixed(2);
        const tip = (-3 - 5.9 * stroke).toFixed(2);
        const bend = (-5.8 - 3.9 * stroke).toFixed(2);
        const pos = ((cfg.x + cfg.speed * t + 35) % 670) - 35;
        const altitude = cfg.y + 4.6 * Math.sin(t * 1.3 + cfg.phase) - 1.2 * stroke + 1.5 * Math.sin(t * 2.3 + cfg.phase);
        const bank = 6 * Math.cos(t * 1.3 + cfg.phase) - 3;
        bird.setAttribute(
          "transform",
          `translate(${pos.toFixed(2)} ${altitude.toFixed(2)}) rotate(${bank.toFixed(1)}) scale(${cfg.scale})`,
        );
        wings.setAttribute(
          "d",
          `M0 -1 Q-5 ${bend} -${reach} ${tip} Q-6 ${Number(bend) + 3} -1 2 L1 2 Q6 ${Number(bend) + 3} ${reach} ${tip} Q5 ${bend} 0 -1Z`,
        );
      });

      const a = t * 5.65;
      const rotation = (a * 1.55 * 180) / Math.PI % 360;
      frontWheelRef.current?.setAttribute("transform", `rotate(${rotation})`);
      backWheelRef.current?.setAttribute("transform", `rotate(${rotation})`);

      const bob = Math.sin(2 * a) * 0.65;
      upperRef.current?.setAttribute("transform", `translate(0 ${bob})`);
      windRef.current?.setAttribute("opacity", String(0.63 + 0.32 * Math.cos(a)));
      sceneRef.current?.style.setProperty("--lane", `${-(t * 100 % 26)}px`);

      for (let i = 0; i < 2; i++) {
        const r = a + i * Math.PI;
        const px = 55 + 9 * Math.cos(r);
        const py = 68 + 9 * Math.sin(r);
        const hx = 44;
        const hy = 40 + bob;
        const dx = px - hx;
        const dy = py - hy;
        const l = Math.hypot(dx, dy);
        const k = Math.sqrt(Math.max(0, 21 * 21 - (l * l) / 4)) / l;
        const kx = hx + dx / 2 + k * dy;
        const ky = hy + dy / 2 - k * dx;
        const leg = i === 0 ? leg0Ref.current : leg1Ref.current;
        const shoe = i === 0 ? shoe0Ref.current : shoe1Ref.current;
        leg?.setAttribute("d", `M${hx} ${hy}L${kx} ${ky}L${px} ${py - 2}`);
        shoe?.setAttribute("d", `M${px - 2} ${py - 1}l8 1`);
        if (i === 0) {
          pedalsRef.current?.setAttribute("d", `M${px} ${py}L${110 - px} ${136 - py}`);
        }
      }
    };

    paint(clockRef.current);

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!activeRide || media.matches) return;

    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      if (document.hidden) {
        last = 0;
      } else {
        if (last) clockRef.current += Math.min(50, now - last) / 1000;
        last = now;
        paint(clockRef.current);
      }
      raf = window.requestAnimationFrame(tick);
    };
    const onMotionChange = () => {
      if (media.matches) {
        window.cancelAnimationFrame(raf);
        raf = 0;
      } else if (!raf) {
        last = 0;
        raf = window.requestAnimationFrame(tick);
      }
    };
    media.addEventListener("change", onMotionChange);
    raf = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(raf);
      media.removeEventListener("change", onMotionChange);
    };
  }, [activeRide, showBike]);

  return (
    <div ref={sceneRef} className={styles.scene} data-travelling={activeRide}>
      <div className={styles.scenery} data-testid="journey-scenery">
        <svg ref={svgRef} className={styles.dhaka} viewBox="0 0 600 125" preserveAspectRatio="none" fill="none" focusable="false">
          <defs>
            <linearGradient id={hazeId} x2="0" y2="1">
              <stop stopColor="#edf9f5" stopOpacity="0" />
              <stop offset="1" stopColor="#cef0e5" />
            </linearGradient>
          </defs>
          <g transform="translate(0 15)">
            <path fill={`url(#${hazeId})`} d="M0 0h600v110H0z" />
            <ellipse ref={sunRef} cx="118" cy="32" rx="19" ry="19" fill="#ffcc93" opacity="0.7" />
          </g>
          {SCENERY_RATES.map(([id], i) => (
            <g
              key={id}
              ref={(el) => { layerRefs.current[i] = el; }}
              data-layer={id}
              transform="translate(0 15)"
            >
              <use href={`/journey-dhaka.svg#${id}`} />
              <use href={`/journey-dhaka.svg#${id}`} x="600" />
            </g>
          ))}
          <g>
            {FLOCK.map((cfg, i) => (
              <g
                key={i}
                ref={(el) => { birdRefs.current[i] = el; }}
                fill={cfg.fill}
                transform={`translate(${cfg.x} ${cfg.y}) scale(${cfg.scale})`}
              >
                <path ref={(el) => { wingRefs.current[i] = el; }} d="M0-1Q-5-10-13-6Q-6-7-1 2H1Q6-7 13-6Q5-10 0-1Z" />
                <path d="M-2 0q.5-2.1 3.7-1.2l2.3.8-1.9.6L.3 2.6-2 3.6l.7-2.3Z" />
              </g>
            ))}
          </g>
        </svg>
        <div className={styles.road} />
      </div>
      <div className={styles.traveller}>
        {showBike ? (
          <svg viewBox="0 0 118 92" fill="none" strokeLinecap="round" strokeLinejoin="round" className={styles.bike}>
            <defs>
              <g id={rimId}>
                <circle r="17.5" fill="#ffffffa6" stroke="#123d38" strokeWidth="4" />
                <circle r="14" stroke="#76ae9e" strokeWidth="1.6" />
                <path d="M-14 0H14M0-14V14M-10-10 10 10M-10 10 10-10" stroke="#65988a" strokeWidth="1.2" />
                <circle r="3" fill="#20574a" />
                <path d="M10 10l-2 2" stroke="#ffae39" strokeWidth="3" />
              </g>
            </defs>
            <ellipse cx="59" cy="88" rx="53" ry="3" fill="#0d4b3a" opacity="0.18" />
            <g ref={windRef} stroke="#248564" strokeWidth="2.2" style={{ display: showWind ? undefined : "none" }}>
              <path d="M4 31H19M10 38H22M1 45H13" />
            </g>
            <g transform="translate(27 68)"><use ref={backWheelRef} href={`#${rimId}`} /></g>
            <g transform="translate(91 68)"><use ref={frontWheelRef} href={`#${rimId}`} /></g>
            <path ref={leg0Ref} d="M42 39 60 54 48 69" strokeWidth="8.3" stroke="#254c52" />
            <path ref={shoe0Ref} d="m46 69h9" stroke="#1a4141" strokeWidth="5" />
            <path d="M27 68 45 45H79L55 68H27ZM55 68 41 36M91 68 77 36 83 34" stroke="#07543d" strokeWidth="4.6" />
            <path d="M45 45H79L55 68M27 68 45 45" stroke="#18ad78" strokeWidth="3.4" />
            <path d="M34 38h13m30-2 6-2" stroke="#143e36" strokeWidth="4.5" />
            <circle cx="55" cy="68" r="6" stroke="#0b4840" strokeWidth="2.4" fill="#7fc6ad" />
            <path ref={pedalsRef} d="M64 68L46 68" stroke="#123b34" strokeWidth="3" />
            <path ref={leg1Ref} d="M44 39 60 54 48 69" strokeWidth="8.5" stroke="#142e3b" />
            <path ref={shoe1Ref} d="M44 68l8 1" strokeWidth="5" stroke="#09382e" />
            <g ref={upperRef}>
              <path d="m44 36 8-16q5-7 13-2l6 8-17 18-10-3Z" fill="#0b7759" stroke="#084d40" strokeWidth="2" />
              <path d="M52 22 43 36l9 3 7-9" fill="#079369" />
              <g transform="rotate(10 34 22)">
                <rect x="21" y="8" width="25" height="25" rx="4.5" fill="#e48120" stroke="#8f501b" strokeWidth="1.7" />
                <rect x="25" y="8" width="21" height="24" rx="4" fill="#ffb43f" />
                <path d="M25 15h21" stroke="#d88424" strokeWidth="2" />
                <path d="M35 28c-5-3-8-7-5-9q2-2 5 1 3-3 5-1 4 3-5 9" fill="white" />
              </g>
              <path d="m62 23 9 13 12-2" stroke="#ae5f35" strokeWidth="5.4" />
              <path d="m62 23 5 7" stroke="#31b683" strokeWidth="8" />
              <path d="m64 19 4-5" stroke="#9a5231" strokeWidth="6" />
              <path d="M64 10q0-6 8-6 7 1 7 8l2 3-2 1-1 4q-6 3-12-4Z" fill="#bf7447" />
              <path d="M62 11q1-7 8-6l3 5-5 7q-5-1-6-6" fill="#163529" />
              <path d="M61 12Q61 1 71 1q8 0 11 8L62 13Z" fill="#094d3e" />
              <path d="m64 7 12-3" stroke="#29bf8e" strokeWidth="2.6" />
              <path d="m73 10 11-1" stroke="#073e34" strokeWidth="3" />
              <circle cx="76.5" cy="12.7" r="1.1" fill="#332717" />
            </g>
          </svg>
        ) : (
          <div className={styles.pin} key={markerKey}><Marker size={22} strokeWidth={2.25} /></div>
        )}
      </div>
    </div>
  );
}
