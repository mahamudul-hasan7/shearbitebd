"use client";
import { MapPin, Phone, MessageCircle } from "lucide-react";
import { useUiText } from "@/lib/i18n/use-ui-text";
import styles from "./rescue-coordination.module.css";
export function RescueContactCard({
  title,
  name,
  address,
  contact,
  phone,
  note,
  avatar,
  verified,
  onMap,
}: {
  title: string;
  name: string;
  address?: string;
  contact?: string;
  phone?: string;
  note?: string;
  avatar?: React.ReactNode;
  verified?: React.ReactNode;
  onMap?: () => void;
}) {
  const tx = useUiText();
  return (
    <section className={styles.panel} data-map-contact={onMap ? true : undefined}>
      <div className={styles.panelBody}>
        {avatar ? (
          <div className="flex items-center gap-3">
            {avatar}
            <div className="min-w-0">
              <p className={styles.contactTitle}>{tx(title)}{verified}</p>
              <h3>{name}</h3>
            </div>
          </div>
        ) : <>
        <p className={styles.contactTitle}>
          <MapPin size={16} />
          {tx(title)}
        </p>
        <h3>{name}</h3>
        </>}
        {(address || !avatar) && <address>
          {address || tx("Address not available. Coordinate by phone.")}
        </address>}
        {contact && <p>{contact}</p>}
        {note && <p className={styles.status}>{note}</p>}
        {onMap && (
          <button type="button" className={styles.openStop} onClick={onMap}
            aria-haspopup="dialog" aria-label={tx("View map") + " · " + tx(title)}>
            <MapPin size={16} aria-hidden="true" />{tx("View map")}
          </button>
        )}
        {phone ? (
          <div className={styles.contactActions}>
            <a href={`tel:${phone}`}>
              <Phone size={16} />
              {tx("Call")}
            </a>
            <a href={`sms:${phone}`}>
              <MessageCircle size={16} />
              {tx("Send SMS")}
            </a>
          </div>
        ) : (
          <p className={styles.status}>
            {tx("Phone contact is not available for this account.")}
          </p>
        )}
      </div>
    </section>
  );
}
