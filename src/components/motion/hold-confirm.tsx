"use client";

import { useEffect, useId, useRef, useState, type PointerEvent } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";
import styles from "./interactions.module.css";

const duration = 800;
type State = "idle" | "press" | "ready" | "again";

export function HoldConfirm({
  children,
  onClick,
  disabled,
  className,
  style,
  ...props
}: Omit<ButtonProps, "children"> & { children: string }) {
  const { language } = useLanguage();
  const bn = language === "bn";
  const hint = useId();
  const [state, setState] = useState<State>("idle");
  const timer = useRef<number | undefined>(undefined);
  const press = useRef<{ id: number; start: number; armed: boolean } | null>(
    null,
  );
  const allowed = useRef(false);

  function reset() {
    clearTimeout(timer.current);
    allowed.current = false;
    press.current = null;
    setState("idle");
  }

  useEffect(() => {
    window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", reset);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", reset);
    };
  }, []);

  function inside(event: PointerEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return (
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom
    );
  }

  function start(event: PointerEvent<HTMLButtonElement>) {
    if (disabled || !event.isPrimary || event.button !== 0) return;
    clearTimeout(timer.current);
    event.currentTarget.setPointerCapture(event.pointerId);
    allowed.current = false;
    press.current = {
      id: event.pointerId,
      start: performance.now(),
      armed: state === "again",
    };
    setState("press");
    timer.current = window.setTimeout(() => setState("ready"), duration);
  }

  function release(event: PointerEvent<HTMLButtonElement>) {
    const current = press.current;
    if (!current || current.id !== event.pointerId) return;
    const elapsed = performance.now() - current.start;
    reset();
    if (disabled || !inside(event)) return;
    if (elapsed >= duration || (current.armed && elapsed < 300)) {
      allowed.current = true;
    } else if (elapsed < 300) {
      setState("again");
      timer.current = window.setTimeout(reset, 3000);
    }
  }

  const message = {
    idle: bn ? "ধরে রাখুন বা দুবার চাপুন" : "Hold or tap twice",
    press: bn ? "ধরে রাখুন…" : "Keep holding…",
    ready: bn ? "নিশ্চিত করতে ছেড়ে দিন" : "Release to confirm",
    again: bn ? "আবার চাপুন" : "Tap again to confirm",
  };
  return (
    <Button
      {...props}
      disabled={disabled}
      className={[styles.hold, className].filter(Boolean).join(" ")}
      aria-label={children}
      aria-describedby={hint}
      data-hold={state}
      style={{ ...style, "--hold-time": duration + "ms" } as React.CSSProperties}
      onPointerDown={start}
      onPointerUp={release}
      onPointerMove={(e) => {
        if (press.current?.id === e.pointerId && !inside(e)) reset();
      }}
      onLostPointerCapture={(e) => {
        if (press.current?.id === e.pointerId) reset();
      }}
      onPointerCancel={reset}
      onBlur={reset}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(event) => {
        // Native keyboard and assistive activation already follow the explicit dialog.
        const confirmed = event.detail === 0 || allowed.current;
        allowed.current = false;
        if (!confirmed || disabled) {
          event.preventDefault();
          return;
        }
        reset();
        onClick?.(event);
      }}
    >
      {children}
      <small id={hint} aria-live="polite">
        {message[state]}
      </small>
    </Button>
  );
}
