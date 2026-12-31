"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { BadgeCheck, Bike, Check, CircleHelp, Copy, Flag, Radio } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { PickupUrgency } from "@/components/donation/pickup-urgency";
import { RescueClock } from "@/components/donor/rescue-clock";
import { RescueContactCard } from "@/components/rescue/rescue-contact-card";
import { useClock } from "@/lib/hooks/use-clock";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { getUiLocale } from "@/lib/i18n/locale";
import { recoveryPlan } from "@/lib/rescue-recovery";
import { ROUTES } from "@/lib/routes";
import type { DonationTrackingData } from "@/services/tracking.service";
import { formatAddress } from "@/features/claims/claim-presentation";
import css from "./tracking.module.css";

export function TrackingReference({ id }: { id: string }) {
  const tx = useUiText();
  const [result, setResult] = useState<"copied" | "manual" | null>(null);
  useEffect(() => {
    if (result !== "copied") return;
    const timer = setTimeout(() => setResult(null), 2500);
    return () => clearTimeout(timer);
  }, [result]);
  return (
    <div className={css.reference}>
      <button type="button" title={id} aria-label={tx("Copy donation reference")} onClick={async () => {
        try {
          await navigator.clipboard.writeText(id);
          setResult("copied");
        } catch { setResult("manual"); }
      }}>
        #{id.slice(-8).toUpperCase()}
        {result === "copied" ? <Check size={15} /> : <Copy size={14} />}
      </button>
      <span role="status">{result === "copied" ? tx("Copied") : result === "manual" ?
        <input readOnly value={id} aria-label={tx("Donation reference")} onFocus={e => e.target.select()} /> : null}</span>
    </div>
  );
}

export function TrackingDeadline({ deadline, assigned }: { deadline: string; assigned: boolean }) {
  const tx = useUiText();
  return (
    <section className={css.deadline}>
      <div className={css.deadlineTitle}>
        <strong>{tx("Pick up by")}</strong>
        <time dateTime={deadline}>{new Date(deadline).toLocaleString(getUiLocale(), {
          day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Dhaka",
        })}</time>
      </div>
      <RescueClock compact deadline={deadline} />
      <PickupUrgency cutoff={Date.parse(deadline)} />
      {assigned && <a className={css.viewMap} href="#tracking-map">{tx("View map")}</a>}
    </section>
  );
}

export function RiderSearch({ data, deadline, stale }: { data: DonationTrackingData; deadline: string; stale: boolean }) {
  const tx = useUiText();
  const now = useClock();
  const claim = data.claim;
  if (!now || !claim || stale) return null;
  const start = new Date(claim.dispatchRestartedAt || claim.reservedAt);
  const { open, riderRadius } = recoveryPlan(start, new Date(deadline), new Date(now), data.donation.priority);
  const minutes = Math.max(0, Math.floor((now - +start) / 60000));
  return (
    <div className={css.search} data-testid="rider-search">
      <strong><Radio size={17} />{tx(open ? "Looking for a rider" : "Pickup window ended")}</strong>
      {open && <>
        <div className={css.stats}>
          <span>{minutes ? tx("Searching for {0} min", minutes.toLocaleString(getUiLocale())) : tx("Search just started")}</span>
          <span>{tx("Search radius: {0} km", riderRadius.toLocaleString(getUiLocale()))}</span>
        </div>
        <p>{tx("No rider yet. Ask the NGO if they can collect the food themselves.")}</p>
      </>}
    </div>
  );
}

export function TrackingContacts({ data }: { data: DonationTrackingData }) {
  const tx = useUiText();
  const { receiverNgo: ngo, volunteer, deliveryAddress, claim } = data;
  const [failed, setFailed] = useState(false);
  if (!ngo && !volunteer) return null;
  return <div className={css.contacts}>
    {ngo && <RescueContactCard title="Receiving NGO" name={ngo.name}
      avatar={ngo.avatarUrl && !failed ?
        <Image src={ngo.avatarUrl} unoptimized alt="" width={40} height={40} className="size-10 rounded-full object-cover" onError={() => setFailed(true)} /> :
        <Avatar initials={ngo.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase()} />}
      verified={ngo.verified ? <BadgeCheck size={18} aria-label={tx("Verified NGO")} className="text-emerald-700" /> : null}
      address={deliveryAddress ? formatAddress(deliveryAddress) : ngo.serviceAreas.join(", ")}
      contact={ngo.contactName?.trim().toLowerCase() !== ngo.name.trim().toLowerCase() ? ngo.contactName : undefined}
      note={claim?.selfPickup ? tx("NGO self-pickup") : undefined}
      phone={ngo.contactPhone} />}
    {volunteer && <RescueContactCard title="Assigned volunteer" name={volunteer.name}
      avatar={<Bike size={24} />} phone={volunteer.phone}
      contact={tx(volunteer.transportMethod.toLowerCase().replaceAll("_", " "))} />}
  </div>;
}

export function TrackingHelp({ data }: { data: DonationTrackingData }) {
  const tx = useUiText();
  const { claim, donation } = data;
  const reportable = claim && ["RESERVED", "ASSIGNED", "PICKED_UP", "DELIVERED", "DISPUTED", "DISTRIBUTED"].includes(claim.status);
  return <div className={css.help}>
    <Link href={ROUTES.donor.support}><CircleHelp size={17} />{tx("Help center")}</Link>
    {reportable && <Link href={ROUTES.donor.reportIssue(donation.id, claim.id)}><Flag size={16} />{tx("Report an issue")}</Link>}
  </div>;
}
