"use client";

import { useState, type ReactNode } from "react";
import { Building2, ChevronDown, MapPin } from "lucide-react";
import { useUiText } from "@/lib/i18n/use-ui-text";
import styles from "./rescue-coordination.module.css";

export function RescueMapDisclosure({
  featured = false,
  expanded = false,
  pickupLabel,
  deliveryLabel,
  showPickup,
  showDelivery,
  children,
}: {
  featured?: boolean;
  expanded?: boolean;
  showPickup?: () => void;
  showDelivery?: () => void;
  pickupLabel: string;
  deliveryLabel?: string;
  children: ReactNode;
}) {
  const [choice, setChoice] = useState<{ featured: boolean; open: boolean }>();
  const open =
    expanded || (choice?.featured === featured ? choice.open : featured);
  const tx = useUiText();
  return (
    <div className={styles.disclosure} data-testid="rescue-journey-map">
      <details
        open={open}
        className={styles.mapDetails}
        onToggle={(event) =>
          setChoice({ featured, open: event.currentTarget.open })
        }
      >
        <summary>
          {tx("Map & saved handover locations")}
          <ChevronDown size={17} aria-hidden="true" />
        </summary>
        {open && <div>{children}</div>}
      </details>
      {!open && (!featured || showPickup || showDelivery) && (
        <dl className={styles.mapPreview}>
          <div>
            <MapPin size={17} aria-hidden="true" />
            <div>
              <dt>{tx("Pickup")}</dt>
              <dd>
                {showPickup ? (
                  <button
                    type="button"
                    className={styles.stopLink}
                    aria-haspopup="dialog"
                    onClick={showPickup}
                  >
                    {pickupLabel} <span>{tx("View map")}</span>
                  </button>
                ) : (
                  pickupLabel
                )}
              </dd>
            </div>
          </div>
          <div>
            <Building2 size={17} aria-hidden="true" />
            <div>
              <dt>{tx("Delivery")}</dt>
              <dd>
                {showDelivery ? (
                  <button
                    type="button"
                    className={styles.stopLink}
                    aria-haspopup="dialog"
                    onClick={showDelivery}
                  >
                    {deliveryLabel || tx("Delivery destination pending")}{" "}
                    <span>{tx("View map")}</span>
                  </button>
                ) : (
                  deliveryLabel || tx("Delivery destination pending")
                )}
              </dd>
            </div>
          </div>
        </dl>
      )}
    </div>
  );
}
