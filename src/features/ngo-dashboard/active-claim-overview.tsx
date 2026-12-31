"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bike,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  MapPin,
  PackageCheck,
  PackageOpen,
  Utensils,
} from "lucide-react";
import { DonationPhoto } from "@/components/donation/donation-photo";
import { stepIcons } from "@/components/progress/journey-rail";
import { DemoBadge } from "@/components/ui/demo-badge";
import { SelfPickupPanel } from "@/features/claims/self-pickup-panel";
import { deliveryTask } from "@/features/claims/types";
import { useClock } from "@/lib/hooks/use-clock";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { collectionTime } from "@/lib/pickup-deadline";
import { buildRescueProgress } from "@/lib/rescue-progress";
import { ROUTES } from "@/lib/routes";
import { claimNextStep } from "./dashboard-presentation";
import type { NGOActiveClaim } from "./types";

export function PendingTasks({ items }: { items: NGOActiveClaim[] }) {
  const bn = useLanguage().language === "bn";
  const tasks = [
    {
      value: "RESERVED",
      label: bn ? "রাইডার দরকার" : "Rider needed",
      Icon: Bike,
      color: "amber",
    },
    {
      value: "RECEIPT",
      label: bn ? "গ্রহণ নিশ্চিত করুন" : "Confirm receipt",
      Icon: ClipboardCheck,
      color: "blue",
    },
    {
      value: "DISTRIBUTION",
      label: bn ? "বিতরণ লিখুন" : "Record distribution",
      Icon: PackageCheck,
      color: "green",
    },
  ];
  const jobs = tasks
    .map((t) => ({
      ...t,
      count: items.filter(
        ({ claim }) =>
          claim.status === t.value ||
          deliveryTask(claim.status, claim) === t.value,
      ).length,
    }))
    .filter((t) => t.count);
  if (!jobs.length) return null;
  return (
    <nav
      className="jobs"
      data-testid="ngo-tasks"
      aria-label={bn ? "এখনকার কাজ" : "Pending tasks"}
    >
      {jobs.map(({ value, label, Icon, color, count }) => (
        <Link
          key={value}
          className={"job " + color}
          href={ROUTES.ngo.claims + "?task=" + value}
        >
          <span className="symbol">
            <Icon size={19} />
          </span>
          <strong>{label}</strong>
          <b>{count.toLocaleString(bn ? "bn-BD" : "en-BD")}</b>
          <ChevronRight size={16} />
        </Link>
      ))}
    </nav>
  );
}

function Rescue({
  item,
  stale,
  retry,
}: {
  item: NGOActiveClaim;
  stale: boolean;
  retry: () => void;
}) {
  const { claim, donation } = item;
  const tx = useUiText();
  const bn = useLanguage().language === "bn";
  const locale = bn ? "bn-BD" : "en-BD";
  const [options, setOptions] = useState(false);
  const now = useClock();
  const before = claim.status === "RESERVED" || claim.status === "ASSIGNED";
  const left =
    before && now !== null
      ? Math.ceil((collectionTime(donation) - now) / 60000)
      : null;
  const expired = left !== null && left <= 0;
  const task = deliveryTask(claim.status, claim);
  const self = claim.selfPickup;
  const model = buildRescueProgress({
    ...claim,
    publishedAt: donation.publishedAt,
  });
  const [label, action] = expired
    ? [tx("Pickup time ended"), tx("View claim")]
    : claim.distributionBlocked
      ? [bn ? "বিতরণ স্থগিত" : "Distribution blocked", tx("View claim")]
      : task === "RECEIPT"
        ? [bn ? "রসিদ বাকি" : "Receipt pending", tx("Record delivery receipt")]
        : task === "DISTRIBUTION"
          ? [
              bn ? "বিতরণের অপেক্ষায়" : "Awaiting distribution",
              bn ? "বিতরণ লিখুন" : "Record distribution",
            ]
          : self
            ? [
                tx("NGO self-pickup"),
                bn ? "সংগ্রহের তথ্য দেখুন" : "View pickup details",
              ]
            : [
                claim.status === "RESERVED"
                  ? bn
                    ? "রাইডারের অপেক্ষায়"
                    : "Waiting for rider"
                  : tx(model.title),
                claim.status === "RESERVED"
                  ? bn
                    ? "সংগ্রহের ব্যবস্থা করুন"
                    : "Arrange pickup"
                  : tx(claimNextStep(claim.status).label),
              ];
  const labels = bn
    ? ["পোস্ট", "ক্লেইম", self ? "নিজে" : "রাইডার", "সংগ্রহ", "গ্রহণ", "বিতরণ"]
    : [
        "Posted",
        "Claimed",
        self ? "Self" : "Rider",
        "Pickup",
        "Receipt",
        "Shared",
      ];
  const km = donation.pickup.distanceKm;
  const Icon = before && !self ? Bike : PackageCheck;
  return (
    <article data-claim-id={claim.id} data-status={claim.status}>
      <div className="item">
        <div className="photo">
          <DonationPhoto
            donation={donation}
            thumbnail
            hideSampleBadge
            fill
            sizes="(max-width: 767px) 110px, 230px"
            className="object-cover"
          />
        </div>
        <div className="detail">
          <div className="bar">
            <span
              className={
                "flag " +
                (claim.distributionBlocked || expired
                  ? "red"
                  : before
                    ? "amber"
                    : "green")
              }
            >
              <Icon size={16} />
              {label}
            </span>
            {left !== null && left > 0 && (
              <span className="clock" data-urgent={left <= 30}>
                <Clock3 size={16} />
                {left >= 60 && (
                  <>
                    {Math.floor(left / 60).toLocaleString(locale)}{" "}
                    {bn ? "ঘণ্টা" : "hr"}{" "}
                  </>
                )}
                {left % 60 !== 0 && (
                  <>
                    {(left % 60).toLocaleString(locale)}{" "}
                    {bn ? "মিনিট" : "min"}{" "}
                  </>
                )}
                {bn ? "বাকি" : "left"}
              </span>
            )}
          </div>
          <h3>
            {donation.title} <DemoBadge show={donation.isDemo} />
          </h3>
          {claim.donorOrganization && (
            <div className="giver">{claim.donorOrganization}</div>
          )}
          <div className="row foodfacts">
            <span className="row">
              <Utensils size={16} />
              {donation.quantity.estimatedMeals.toLocaleString(locale)}{" "}
              {bn ? "বেলার খাবার" : "meals"}
            </span>
            <span className="row">
              <MapPin size={16} />
              {donation.pickup.approximateArea}
              {km !== undefined &&
                " · ~" +
                  km.toLocaleString(locale, { maximumFractionDigits: 1 }) +
                  (bn ? " কিমি" : " km")}
            </span>
          </div>
        </div>
      </div>
      <ol
        className="stage"
        aria-label={tx(model.title)}
        data-testid="rescue-stage-summary"
        data-stale={stale}
      >
        {model.steps.map((step, k) => {
          const Marker = k < model.index ? Check : stepIcons[step.icon];
          return (
            <li
              key={step.id}
              aria-current={k === model.index ? "step" : undefined}
              className={
                "point " +
                (k < model.index ? "done" : k === model.index ? "now" : "")
              }
            >
              <span>
                <Marker size={15} />
              </span>
              <small>{labels[k]}</small>
            </li>
          );
        })}
      </ol>
      {before &&
        !expired &&
        claim.estimatedPickupAt &&
        Number.isFinite(Date.parse(claim.estimatedPickupAt)) && (
          <p className="note">
            {tx(
              "Expected pickup: {0}",
              new Date(claim.estimatedPickupAt).toLocaleTimeString(locale, {
                timeZone: "Asia/Dhaka",
                hour: "numeric",
                minute: "2-digit",
              }),
            )}
          </p>
        )}
      <div className="cta">
        <Link className="control solid" href={ROUTES.ngo.claim(claim.id)}>
          <Icon size={18} />
          {action}
          <ArrowRight size={16} />
        </Link>
        {claim.status === "RESERVED" && !expired && (
          <button
            type="button"
            className="control"
            aria-expanded={options}
            disabled={stale}
            onClick={() => setOptions(!options)}
          >
            <PackageOpen size={18} />
            {bn ? "নিজে সংগ্রহ করুন" : "Self-pickup"}
          </button>
        )}
      </div>
      {options && claim.status === "RESERVED" && !expired && (
        <div className="mt-3">
          <SelfPickupPanel
            claim={claim}
            stale={stale}
            refresh={retry}
            initiallyOpen
          />
        </div>
      )}
    </article>
  );
}

export function ActiveClaimOverview({
  items,
  stale,
  retry,
}: {
  items: NGOActiveClaim[];
  stale: boolean;
  retry: () => void;
}) {
  const [selected, setSelected] = useState("");
  const bn = useLanguage().language === "bn";
  const index = Math.max(
    0,
    items.findIndex((item) => item.claim.id === selected),
  );
  const item = items[index];
  const move = (delta: number) =>
    setSelected(items[(index + items.length + delta) % items.length].claim.id);
  if (!item) return null;
  return (
    <section
      className="panel focus"
      data-testid="ngo-active-work"
      aria-labelledby="ngo-active-title"
    >
      <div className="bar">
        <h2 id="ngo-active-title">
          {bn ? "চলমান কাজ" : "Active rescues"}
          <b className="count">
            {items.length.toLocaleString(bn ? "bn-BD" : "en-BD")}
          </b>
        </h2>
        <div className="row pager">
          {items.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => move(-1)}
                aria-label={bn ? "আগের কাজ" : "Previous rescue"}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={() => move(1)}
                aria-label={bn ? "পরের কাজ" : "Next rescue"}
              >
                <ChevronRight size={18} />
              </button>
            </>
          )}
          <Link href={ROUTES.ngo.claims} className="row more">
            {bn ? "সব দেখুন" : "View all"}
            <ArrowRight size={15} />
          </Link>
        </div>
      </div>
      <Rescue key={item.claim.id} item={item} stale={stale} retry={retry} />
    </section>
  );
}
