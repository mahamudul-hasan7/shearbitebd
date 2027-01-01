"use client";
import { useLayoutEffect, useRef } from "react";
import styles from "./interactions.module.css";

export function SwitchThumb({ checked }: { checked: boolean }) {
  const thumb = useRef<HTMLSpanElement>(null);
  const previous = useRef(checked);
  useLayoutEffect(() => {
    if (previous.current === checked) return;
    previous.current = checked;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = thumb.current?.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.3,.83)", offset: 0.32 },
        { transform: "scale(.9,1.1)", offset: 0.7 },
        { transform: "scale(1)" },
      ],
      { duration: 310, easing: "ease-out" },
    );
    return () => animation?.cancel();
  }, [checked]);
  return (
    <span
      ref={thumb}
      aria-hidden="true"
      className={styles.thumb}
      data-on={checked}
    />
  );
}
