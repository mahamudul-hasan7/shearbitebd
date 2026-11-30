import { Badge } from "./badge";
export function DemoBadge({ show, className }: { show?: boolean; className?: string }) {
  return show ? <Badge tone="accent" data-demo="true" className={`ml-1.5 shrink-0 align-middle whitespace-nowrap ${className || ""}`}>DEMO</Badge> : null;
}
