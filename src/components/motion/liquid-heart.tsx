"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import styles from "./interactions.module.css";

const heart =
  "M12 21C9 18.4 2 13.7 2 7.9 2 2.7 8 1.1 12 5.7 16 1.1 22 2.7 22 7.9 22 13.7 15 18.4 12 21Z";

export function LiquidHeart({
  saved,
  size = 19,
}: {
  saved: boolean;
  size?: number;
}) {
  const id = useId();
  return (
    <svg
      className={styles.heart}
      data-saved={saved}
      width={size}
      height={size}
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
    >
      <defs>
        <clipPath id={id}>
          <path d={heart} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <g className={styles.level}>
          <path
            className={styles.wave}
            fill="currentColor"
            d="M-24 0Q-18 -5 -12 0T0 0T12 0T24 0T36 0T48 0V30H-24Z"
          />
          <path
            d="M6 8Q6.4 6 8 6"
            stroke="white"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity=".7"
          />
        </g>
      </g>
      <path
        d={heart}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// Momentary feedback for save commands. Only favourites retain a filled heart.
export function SaveButton({
  onClick,
  ...props
}: Omit<ButtonProps, "leftIcon">) {
  const [pulse, setPulse] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <Button
      {...props}
      leftIcon={<LiquidHeart saved={pulse} size={17} />}
      onClick={(event) => {
        window.clearTimeout(timer.current);
        setPulse(true);
        timer.current = window.setTimeout(() => setPulse(false), 620);
        onClick?.(event);
      }}
    />
  );
}
