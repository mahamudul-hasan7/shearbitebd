"use client";

import { useId, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { MapPin, Bike, ChevronDown, ChevronUp } from "lucide-react";
import { useUiText } from "@/lib/i18n/use-ui-text";
import styles from "./mission-map-sheet.module.css";

type Drag = { id: number; start: number; distance: number; scale: number; moved: boolean };

export function MissionMapSheet({
  children,
  title,
  status,
  stage,
  foodList,
}: {
  children: ReactNode;
  title: string;
  status: string;
  stage?: string;
  foodList?: { show: string; hide: string };
}) {
  const tx = useUiText();
  const bodyId = useId();
  const sheet = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const [open, setOpen] = useState(!!foodList);
  const Icon=foodList?MapPin:Bike;
  const hint=foodList ? (open ? foodList.hide : foodList.show) : undefined;

  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [stage]);

  function start(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || !sheet.current) return;
    suppressClick.current = false;
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    drag.current = {
      id: event.pointerId,
      start: event.clientY,
      // Pointer coordinates include page zoom, while CSS translation uses layout pixels.
      scale: handle.getBoundingClientRect().height / handle.offsetHeight,
      distance: sheet.current.offsetHeight - handle.offsetHeight,
      moved: false,
    };
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId || !sheet.current) return;
    const dy = (event.clientY - gesture.start) / gesture.scale;
    if (!gesture.moved && Math.abs(dy) < 6) return;
    gesture.moved = true;
    const top = Math.max(0, Math.min(gesture.distance, (open ? 0 : gesture.distance) + dy));
    sheet.current.style.setProperty("--drag-y", top + "px");
    sheet.current.dataset.dragging = "true";
  }

  function finish(event: PointerEvent<HTMLButtonElement>) {
    const gesture = drag.current;
    if (!gesture || event.pointerId !== gesture.id) return;
    drag.current = null;
    sheet.current?.style.removeProperty("--drag-y");
    sheet.current?.removeAttribute("data-dragging");
    if (event.type !== "pointerup" || !gesture.moved) return;
    suppressClick.current = true;
    const dy = event.clientY - gesture.start;
    if (Math.abs(dy) >= Math.min(40, gesture.distance / 4)) setOpen(dy < 0);
  }

  return (
    <div className={styles.reserve}>
      <div className={styles.sheet} data-food={!!foodList} data-open={open} data-testid="mission-map-sheet" ref={sheet}>
        <button
          type="button"
          data-testid="mission-sheet-handle"
          className={styles.handle}
          aria-expanded={open}
          aria-controls={bodyId}
          aria-label={(hint ?? tx(open ? "Hide mission actions" : "Show mission actions")) + " · " + status}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={finish}
          onPointerCancel={finish}
          onLostPointerCapture={finish}
          onClick={(event) => {
            // A swipe may also generate a synthetic click on the captured pointer.
            if (event.detail === 0 || !suppressClick.current) setOpen((value) => !value);
            suppressClick.current = false;
          }}
        >
          <span className={styles.icon}>
            <Icon size={21} aria-hidden="true" />
          </span>
          <span className={styles.copy}>
            <strong>
              {status} · {title}
            </strong>
            <span>{hint ?? tx(open ? "Swipe down for the map" : "Swipe up for mission actions")}</span>
          </span>
          {open ? <ChevronDown aria-hidden="true" /> : <ChevronUp aria-hidden="true" />}
        </button>
        <div className={styles.scroll} id={bodyId} ref={body} inert={!open} aria-hidden={!open}>
          {children}
        </div>
      </div>
    </div>
  );
}
