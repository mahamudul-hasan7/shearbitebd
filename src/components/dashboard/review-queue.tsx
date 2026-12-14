"use client";

import Link from "next/link";
import { ArrowRight, Clock3 } from "lucide-react";
import { DemoBadge } from "@/components/ui/demo-badge";
import { getUiLocale } from "@/lib/i18n/locale";
import { useUiText } from "@/lib/i18n/use-ui-text";

type ReviewItem = { id: string; title: string; href: string; isDemo?: boolean };

// Keep the original post or claim reachable while the workflow is paused.
export function ReviewQueue({ items }: { items: ReviewItem[] }) {
  const tx = useUiText();
  if (!items.length) return null;
  const heading = tx("Under review ({0})", items.length.toLocaleString(getUiLocale()));
  const list = (
    <ul className="min-w-0 divide-y divide-amber-200/70">
      {items.map(item => (
        <li key={item.id}>
          <Link href={item.href} className="flex min-h-11 min-w-0 items-center gap-2 py-1 text-sm font-semibold hover:underline">
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{item.title}</span>
            <DemoBadge show={item.isDemo} />
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <section aria-label={heading} data-testid="review-queue" className="min-w-0 rounded-xl border border-amber-200 bg-amber-50/90 px-4 text-amber-950">
      {items.length === 1 ? (
        <>
          <h2 className="flex items-center gap-2 pt-3 text-sm font-bold">
            <Clock3 aria-hidden="true" className="size-4" />{heading}
          </h2>
          {list}
        </>
      ) : (
        <details>
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-bold">{heading}</summary>
          {list}
        </details>
      )}
    </section>
  );
}
