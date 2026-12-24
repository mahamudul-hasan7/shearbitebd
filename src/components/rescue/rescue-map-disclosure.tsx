"use client";

import { useState, type ReactNode } from "react";
import { Building2, ChevronDown, MapPin } from "lucide-react";
import { useUiText } from "@/lib/i18n/use-ui-text";
import styles from "./rescue-coordination.module.css";

export function RescueMapDisclosure({ featured = false, pickupLabel, deliveryLabel, children }: {
  featured?: boolean;
  pickupLabel: string;
  deliveryLabel?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(featured);
  const tx = useUiText();
  return (
    <div className={styles.disclosure} data-testid="rescue-journey-map">
      <details open={open} className={styles.mapDetails} onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary>{tx("Map & saved handover locations")}<ChevronDown size={17} aria-hidden="true" /></summary>
        {open && <div>{children}</div>}
      </details>
      {!open && !featured && (
        <dl className={styles.mapPreview}>
          <div><MapPin size={17} aria-hidden="true" /><div><dt>{tx("Pickup")}</dt><dd>{pickupLabel}</dd></div></div>
          <div><Building2 size={17} aria-hidden="true" /><div><dt>{tx("Delivery")}</dt><dd>{deliveryLabel || tx("Delivery destination pending")}</dd></div></div>
        </dl>
      )}
    </div>
  );
}
