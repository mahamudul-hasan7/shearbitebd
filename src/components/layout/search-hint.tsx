"use client";

import { useEffect, useState } from "react";

// Only the decorative hint changes. The input value and accessible label stay stable.
export function SearchHint({ bn }: { bn: boolean }) {
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    if (!Intl.Segmenter) return;
    const segmenter = new Intl.Segmenter(bn ? "bn" : "en");
    const hints = bn ? ["পেজ খুঁজুন", "রেসকিউ আইডি"] : ["Find a page", "Rescue ID"];
    // Keep Bengali vowel signs and conjuncts with their base characters.
    const words = hints.map((hint) =>
      Array.from(segmenter.segment(hint), ({ segment }) => segment),
    );
    const motion = window.matchMedia(
      "(min-width: 640px) and (prefers-reduced-motion: no-preference)",
    );
    let timer: number;

    function restart() {
      window.clearTimeout(timer);
      if (document.hidden || !motion.matches) {
        setText(null);
        return;
      }
      let index = 0;
      let length = 0;
      let deleting = false;
      function tick() {
        const word = words[index];
        length += deleting ? -1 : 1;
        setText(word.slice(0, length).join(""));
        let delay = deleting ? 45 : bn ? 145 : 90;
        if (length === word.length) {
          deleting = true;
          delay = 2300;
        } else if (length === 0) {
          deleting = false;
          index = (index + 1) % words.length;
          delay = 240;
        }
        timer = window.setTimeout(tick, delay);
      }
      tick();
    }

    restart();
    motion.addEventListener("change", restart);
    document.addEventListener("visibilitychange", restart);
    return () => {
      window.clearTimeout(timer);
      motion.removeEventListener("change", restart);
      document.removeEventListener("visibilitychange", restart);
    };
  }, [bn]);

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 left-9 right-2 flex items-center overflow-hidden whitespace-nowrap text-xs text-slate-500 md:text-sm"
    >
      {text ?? (bn ? "পেজ বা আইডি" : "Page or ID")}
      {text !== null && (
        <span className="ml-0.5 h-4 w-px shrink-0 bg-emerald-700 motion-safe:animate-pulse" />
      )}
    </span>
  );
}
