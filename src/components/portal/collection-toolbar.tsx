import type { ReactNode } from "react";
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
  return (
    <div role="group" aria-label={label} className={styles.tabs}>
      {options.map((option) => {
        const active = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            data-compact-control="true"
            aria-pressed={active}
            data-tone={option.tone}
            onClick={() => onChange(option.id)}
            className={styles.tab}
          >
            <span>{option.label}</span>
            {option.count !== undefined && (
              <span className={styles.tabBadge}>{option.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
