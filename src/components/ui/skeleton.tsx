import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-xl bg-brand-100", className)} {...props} />;
}

export function SkeletonGroup({ label = "Loading content", children, className }: { label?: string; children: ReactNode; className?: string }) {
  return (
    <div role="status" aria-label={label} className={className}>
      {children}
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function WorkspaceSkeleton({label, className}: {label:string; className?:string}) {
  return (
    <SkeletonGroup label={label} className={cn("grid gap-4 p-4", className)}>
      <Skeleton className="h-5 w-2/5" />
      {[1,2,3].map(n => <div key={n} className="flex items-center gap-4">
        <Skeleton className="size-14 shrink-0" />
        <div className="grid flex-1 gap-2">
          <Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" />
        </div>
      </div>)}
    </SkeletonGroup>
  );
}
