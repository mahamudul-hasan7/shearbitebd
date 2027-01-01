"use client";

import { useLayoutEffect, useRef, type ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/utils";
import styles from "./interactions.module.css";

type Props = ComponentPropsWithoutRef<"div"> & {
  tone: "soft" | "paper" | "brand" | "map" | "filter";
};

export function GlideTabs({ tone, children, className, ...props }: Props) {
  const group = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLElement>(null);
  const previous = useRef<HTMLButtonElement | null>(null);

  useLayoutEffect(() => {
    const root = group.current;
    const ink = pill.current;
    if (!root || !ink) return;
    const selected = root.querySelector<HTMLButtonElement>(
      ':scope > button:is([aria-pressed="true"],[aria-selected="true"])',
    );
    function align(glide = false) {
      if (!root || !ink) return;
      if (!selected?.offsetWidth) {
        delete root.dataset.aligned;
        previous.current = null;
        return;
      }
      // Offset coordinates already use the same CSS pixels as the 80% mobile layout.
      const before = ink.getBoundingClientRect();
      const x = selected.offsetLeft;
      const y = selected.offsetTop;
      ink.style.transform = `translate(${x}px,${y}px)`;
      ink.style.width = selected.offsetWidth + "px";
      ink.style.height = selected.offsetHeight + "px";
      ink.style.borderRadius = getComputedStyle(selected).borderRadius;
      ink.dataset.tone = selected.dataset.tone ?? "";
      root.dataset.aligned = "true";
      if (
        glide &&
        previous.current &&
        previous.current !== selected &&
        before.width &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        ink.getAnimations().forEach((a) => a.cancel());
        const after = ink.getBoundingClientRect();
        const zoom = after.width / selected.offsetWidth;
        if (zoom) {
          ink.animate(
            [
              {
                transform: `translate(${x + (before.left - after.left) / zoom}px,${y + (before.top - after.top) / zoom}px)`,
                width: before.width / zoom + "px",
                height: before.height / zoom + "px",
              },
              {
                transform: ink.style.transform,
                width: ink.style.width,
                height: ink.style.height,
              },
            ],
            { duration: 295, easing: "cubic-bezier(.22,1,.32,1)" },
          );
        }
      }
      previous.current = selected;
    }
    align(true);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => {
      if (motion.matches) ink.getAnimations().forEach((a) => a.cancel());
    };
    motion.addEventListener("change", stop);
    const observer = new ResizeObserver(() => align());
    observer.observe(root);
    root
      .querySelectorAll(":scope > button")
      .forEach((button) => observer.observe(button));
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", stop);
    };
  }, [children]);

  return (
    <div
      {...props}
      ref={group}
      className={cn(className, styles.tabs)}
      data-glide={tone}
    >
      <i ref={pill} className={styles.pill} aria-hidden="true" />
      {children}
    </div>
  );
}
