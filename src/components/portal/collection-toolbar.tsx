"use client";

import { GlideTabs } from "@/components/motion/glide-tabs";
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";
import { cn } from "@/lib/utils";
import styles from "./collection-toolbar.module.css";

export const collectionToolbarStyles = styles;

export interface CollectionFilterOption<T extends string> {
  id: T;
  label: string;
  count?: number;
  tone?: "default" | "danger";
}

export function CollectionToolbar({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div role="search" aria-label={label} className={cn(styles.toolbar, className)}>
      {children}
    </div>
  );
}

export function CollectionFilterTabs<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly CollectionFilterOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { language } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const selected = options.find((option) => option.id === value);
  const more = language === "bn" ? "আরও ফিল্টার" : "More filters";
  const less = language === "bn" ? "বন্ধ করুন" : "Close filters";

  useLayoutEffect(() => {
    const group = toggle.current?.parentElement;
    if (!expanded || !group) return;
    const dock = document.querySelector('[data-testid="mobile-bottom-nav"]');
    const bottom = dock?.getBoundingClientRect().top || window.innerHeight;
    if (group.getBoundingClientRect().bottom > bottom) {
      group.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }, [expanded]);

  function choose(id: T) {
    onChange(id);
    if (expanded) {
      setExpanded(false);
      toggle.current?.focus({ preventScroll: true });
    }
  }

  return (
    <div role="group" aria-label={label} className="min-w-0 scroll-mt-32">
      <button
        ref={toggle}
        type="button"
        className={styles.filterToggle}
        aria-expanded={expanded}
        aria-controls={listId}
        onClick={() => setExpanded(!expanded)}
      >
        <span>
          {selected?.label ?? label}
          {selected?.count !== undefined && ` (${selected.count})`}
        </span>
        <span>
          {expanded ? less : more}
          <ChevronDown size={16} aria-hidden="true" />
        </span>
      </button>
      <GlideTabs tone="filter" id={listId} className={styles.tabs} data-expanded={expanded}>
        {options.map((option) => {
          const active = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              data-compact-control="true"
              aria-pressed={active}
              data-tone={option.tone}
              onClick={() => choose(option.id)}
              className={styles.tab}
            >
              <span>{option.label}</span>
              {option.count !== undefined && (
                <span className={styles.tabBadge}>{option.count}</span>
              )}
            </button>
          );
        })}
      </GlideTabs>
    </div>
  );
}
