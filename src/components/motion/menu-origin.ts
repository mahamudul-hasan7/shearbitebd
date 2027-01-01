"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

// The button and the menu may be in different coordinate systems (e.g. a modal dialog).
export function anchorMenu(
  trigger: HTMLElement | null,
  panel: HTMLElement | null,
) {
  if (!trigger || !panel || !panel.offsetWidth) return;
  const button = trigger.getBoundingClientRect();
  // Measure the resting box, even during the scale-in animation.
  const transform = panel.style.transform;
  panel.style.setProperty("transform", "none", "important");
  const rect = panel.getBoundingClientRect();
  panel.style.transform = transform;
  const center = button.left + button.width / 2;
  const x = Math.max(
    0,
    Math.min(100, (100 * (center - rect.left)) / rect.width),
  );
  const above = rect.top + rect.height / 2 < button.top + button.height / 2;
  panel.style.transformOrigin = `${x}% ${above ? "bottom" : "top"}`;
}

export function useMenuOrigin(
  open: boolean,
  trigger: RefObject<HTMLButtonElement | null>,
) {
  const menu = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open || !trigger.current || !menu.current) return;
    const update = () => anchorMenu(trigger.current, menu.current);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(trigger.current);
    observer.observe(menu.current);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("resize", update);
      observer.disconnect();
    };
  }, [open, trigger]);
  return menu;
}
