"use client";

import { useLayoutEffect, useRef, type ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/utils";
import styles from "./interactions.module.css";

type Props = ComponentPropsWithoutRef<"div"> & {
  as?: "div" | "nav";
  tone: "soft" | "paper" | "brand" | "map" | "filter" | "landing" |
    "login" | "admin" | "preset" | "chart" | "access";
};

// Next may remount a link group when switching routes. Remember only the
// last local navigation, and measure both links in the new layout.
let navigation: { from: string; to: string; time: number } | undefined;

export function GlideTabs({
  as: Group = "div", tone, children, className, ...props
}: Props) {
  const group = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLElement>(null);
  const previous = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const root = group.current;
    const ink = pill.current;
    if (!root || !ink) return;
    const selected = root.querySelector<HTMLElement>(
      ':scope > :is(button[aria-pressed="true"], button[aria-selected="true"], a[aria-current="page"])',
    );
    const pending = navigation;
    const from = selected instanceof HTMLAnchorElement && pending &&
      pending.to === selected.href && performance.now() - pending.time < 2500
      ? Array.from(root.querySelectorAll<HTMLAnchorElement>(":scope > a"))
          .find((link) => link.href === pending.from)
      : undefined;
    if (from) navigation = undefined;

    function align(glide = false) {
      if (!root || !ink) return;
      if (!selected?.offsetWidth) {
        delete root.dataset.aligned;
        previous.current = null;
        return;
      }
      // Offset coordinates already use the same CSS pixels as the 80% mobile layout.
      const origin = previous.current ?? from;
      const before = previous.current ? ink.getBoundingClientRect() : from?.getBoundingClientRect();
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
        origin &&
        origin !== selected &&
        before?.width &&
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
      .querySelectorAll(":scope > :is(button,a)")
      .forEach((button) => observer.observe(button));
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", stop);
    };
  }, [children]);

  return (
    <Group
      {...props}
      ref={group}
      onClickCapture={(event) => {
        props.onClickCapture?.(event);
        if (Group !== "nav" || event.defaultPrevented || event.metaKey ||
            event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = event.target instanceof Element ? event.target.closest("a") : null;
        const active = event.currentTarget.querySelector<HTMLAnchorElement>('a[aria-current="page"]');
        if (link && active && link !== active) {
          navigation = { from: active.href, to: link.href, time: performance.now() };
        }
      }}
      className={cn(className, styles.tabs)}
      data-glide={tone}
    >
      <i ref={pill} className={styles.pill} aria-hidden="true" />
      {children}
    </Group>
  );
}
