import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <Card className="grid place-items-center px-4 py-6 sm:px-6 sm:py-10 text-center">
      <span className="grid size-10 sm:size-12 place-items-center rounded-xl sm:rounded-card bg-[var(--role-soft,var(--brand-100))] text-[var(--role-ink,var(--brand-700))]">
        <Icon className="size-5 sm:size-6" aria-hidden="true" />
      </span>
      <h3 className="mt-3 sm:mt-4 text-base sm:text-lg font-bold text-ink-900">{title}</h3>
      <p className="mt-1.5 sm:mt-2 max-w-md text-xs sm:text-sm leading-5 sm:leading-6 text-muted-600">
        {description}
      </p>
      {action && <div className="mt-4 sm:mt-5">{action}</div>}
    </Card>
  );
}
