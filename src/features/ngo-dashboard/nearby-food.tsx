"use client";
import { GlideTabs } from "@/components/motion/glide-tabs";
import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronRight,
  Clock3,
  List,
  Map as MapIcon,
  MapPin,
} from "lucide-react";
import { DonationPhoto } from "@/components/donation/donation-photo";
import { LocationMap } from "@/components/maps/location-map";
import { MissionMapSheet } from "@/features/volunteer-dashboard/mission-map-sheet";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { useClock } from "@/lib/hooks/use-clock";
import { collectionTime, earliestCollection } from "@/lib/pickup-deadline";
import { ROUTES } from "@/lib/routes";
import type { DonationView } from "@/types/domain";
import { foodPinGroups, NEARBY_RADIUS_KM } from "./dashboard-presentation";
import type { NGODashboardData } from "./types";

export function NearbyFood({
  data,
  quickClaim,
}: {
  data: NGODashboardData;
  quickClaim: ReactNode;
}) {
  const bn = useLanguage().language === "bn";
  const tx = useUiText();
  const locale = bn ? "bn-BD" : "en-BD";
  const n = (v: number) => v.toLocaleString(locale);
  const [map, setMap] = useState(false);
  const [selected, setSelected] = useState("");
  const [nearest, setNearest] = useState(false);
  const now = useClock();
  const { hasLocation, unmappedDonations } = data.stats;
  const sortNear = nearest && hasLocation;
  const title = hasLocation
    ? bn
      ? "কাছের খাবার"
      : "Nearby food"
    : bn
      ? "পাওয়া যাচ্ছে"
      : "Available food";
  // Only rebuild map pins when a post expires, not on every clock tick.
  const expiredThrough = data.nearbyFood.reduce((cutoff, food) => {
    const deadline = collectionTime(food);
    return now !== null && deadline <= now
      ? Math.max(deadline, cutoff)
      : cutoff;
  }, 0);
  const sorted = useMemo(
    () =>
      data.nearbyFood
        .filter((f) => collectionTime(f) > expiredThrough)
        .sort(
          (a, b) =>
            (sortNear
              ? (a.pickup.distanceKm ?? Infinity) -
                (b.pickup.distanceKm ?? Infinity)
              : 0) || earliestCollection(a, b),
        ),
    [data.nearbyFood, sortNear, expiredThrough],
  );
  const groups = useMemo(() => foodPinGroups(sorted), [sorted]);
  const group = groups.get(selected);
  const points = useMemo(
    () =>
      Array.from(groups, ([id, foods]) => {
        const first = foods[0];
        const count = foods.length;
        const pinLabel =
          count > 1
            ? count.toLocaleString(locale) + (bn ? "টি পোস্ট" : " posts")
            : first.quantity.estimatedMeals.toLocaleString(locale) +
              (bn ? " বেলা" : " meals");
        return {
          id,
          coordinates: first.pickup.approximateCoordinates!,
          label: count > 1 ? pinLabel : first.title,
          description: first.pickup.approximateArea,
          pinLabel,
          approximate: true,
        };
      }),
    [groups, bn, locale],
  );
  const browse = (
    <Link className="row more" href={ROUTES.ngo.discover}>
      {bn ? "সব খাবার দেখুন" : "Browse all food"}
      <ArrowRight size={15} />
    </Link>
  );
  const rows = (list: DonationView[], inSheet = false) =>
    list.map((food) => {
      const minutes =
        now === null
          ? null
          : Math.max(0, Math.ceil((collectionTime(food) - now) / 60000));
      const km = food.pickup.distanceKm;
      return (
        <div key={food.id} className="foodEntry">
          <Link
            className="food"
            data-selected={group?.includes(food)}
            href={ROUTES.ngo.donation(food.id)}
          >
            <span className="thumb">
              <DonationPhoto
                donation={food}
                thumbnail
                hideSampleBadge
                fill
                sizes="80px"
                className="object-cover"
              />
            </span>
            <div>
              <h4>{food.title}</h4>
              <p>
                {n(food.quantity.estimatedMeals)} {bn ? "বেলার খাবার" : "meals"}{" "}
                · {food.pickup.approximateArea}
                {km !== undefined &&
                  " · ~" +
                    km.toLocaleString(locale, { maximumFractionDigits: 1 }) +
                    (bn ? " কিমি" : " km")}
              </p>
              {minutes !== null && (
                <small className={minutes <= 30 ? "row due" : "row"}>
                  <Clock3 size={14} />
                  {n(minutes)} {bn ? "মিনিট বাকি" : "min left"}
                </small>
              )}
            </div>
            <ChevronRight size={18} />
          </Link>
          {!inSheet && data.recommendedDonation?.id === food.id && quickClaim}
        </div>
      );
    });
  const selection = group ?? sorted.slice(0, 3);
  const sheetItems = group ?? sorted;
  const mode = map && points.length > 0;
  return (
    <section
      className="panel nearby"
      aria-label={title}
      data-testid="nearby-food"
      data-map={mode}
    >
      <div className="bar">
        <h2>
          {title}
          <b className="count" data-stat="nearby">
            {n(sorted.length)}
          </b>
        </h2>
        {points.length > 0 && (
          <GlideTabs tone="map" className="tabs row">
            <button
              className="row"
              type="button"
              aria-pressed={!mode}
              onClick={() => setMap(false)}
            >
              <List size={16} />
              {bn ? "তালিকা" : "List"}
            </button>
            <button
              className="row"
              type="button"
              aria-pressed={mode}
              onClick={() => setMap(true)}
            >
              <MapIcon size={16} />
              {bn ? "ম্যাপ" : "Map"}
            </button>
          </GlideTabs>
        )}
        <div className="row sort">
          {hasLocation ? (
            <Link className="row" href={ROUTES.ngo.addresses}>
              <MapPin size={16} />
              {bn
                ? n(NEARBY_RADIUS_KM) + " কিমির মধ্যে"
                : "Within " + NEARBY_RADIUS_KM + " km"}
            </Link>
          ) : (
            <Link
              className="row"
              data-testid="ngo-location-needed"
              href={ROUTES.ngo.addresses}
            >
              <MapPin size={16} />
              {tx("Set location")}
            </Link>
          )}
          <select
            aria-label={bn ? "সাজান" : "Sort food"}
            value={sortNear ? "near" : "time"}
            onChange={(e) => {
              setNearest(e.target.value === "near");
              setSelected("");
            }}
          >
            <option value="time">{bn ? "সময় কম আগে" : "Soonest first"}</option>
            <option value="near" disabled={!hasLocation}>
              {bn ? "নিকটতম আগে" : "Nearest first"}
            </option>
          </select>
        </div>
      </div>
      {!hasLocation && (
        <p className="note">
          {tx("Set your saved NGO location to check nearby food.")}
        </p>
      )}
      {hasLocation && unmappedDonations > 0 && (
        <p className="note">
          {tx(
            "{0} available posts have no location pin.",
            n(unmappedDonations),
          )}
        </p>
      )}
      <div className="browse" data-pins={points.length > 0}>
        {points.length > 0 && (
          <div className="geo">
            <LocationMap
              expandable
              desktopExpand
              className="h-[270px] min-[900px]:h-[325px]"
              points={points}
              selectedId={group ? selected : undefined}
              onSelect={setSelected}
              label={bn ? "আনুমানিক পিকআপ এলাকা" : "Approximate pickup areas"}
              expandedPanel={
                <MissionMapSheet
                  key={group ? selected : "all"}
                  title={group?.[0].pickup.approximateArea ?? title}
                  status={n(sheetItems.length) + (bn ? "টি পোস্ট" : " posts")}
                  foodList={{
                    show: bn ? "তালিকা দেখতে উপরে টানুন" : "Swipe up for food",
                    hide: bn ? "ম্যাপ দেখতে নিচে টানুন" : "Swipe down for map",
                  }}
                >
                  <div className="foods">
                    {rows(sheetItems, true)}
                    {browse}
                  </div>
                </MissionMapSheet>
              }
            />
            <p className="note">
              {bn
                ? "পিন আনুমানিক। ক্লেইমের পর পুরো ঠিকানা দেখবেন।"
                : "Approximate pins. Claim to see the exact address."}
            </p>
          </div>
        )}
        <div className="foods">
          {group && (
            <button
              className="row more"
              type="button"
              onClick={() => setSelected("")}
            >
              {bn ? "সব পিন দেখুন" : "Show all pins"}
            </button>
          )}
          {rows(selection)}
          {!selection.length && (
            <p className="note">
              {hasLocation
                ? bn
                  ? "কাছে এখন কোনো খাবার নেই।"
                  : "No nearby food right now."
                : bn
                  ? "এই মুহূর্তে মিলে এমন খাবার নেই।"
                  : "No matching food right now."}
            </p>
          )}
          {browse}
        </div>
      </div>
    </section>
  );
}
