"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock3, List, MapPin } from "lucide-react";
import { DonationPhoto } from "@/components/donation/donation-photo";
import { LocationMap } from "@/components/maps/location-map";
import { useLanguage } from "@/lib/i18n/language-context";
import { useClock } from "@/lib/hooks/use-clock";
import { collectionTime, earliestCollection } from "@/lib/pickup-deadline";
import { ROUTES } from "@/lib/routes";
import type { DonationView } from "@/types/domain";
import styles from "./ngo-dashboard.module.css";

export function NearbyFood({ foods }: { foods: DonationView[] }) {
  const bn = useLanguage().language === "bn";
  const n = (value: number) => value.toLocaleString(bn ? "bn-BD" : "en-BD");
  const [map, setMap] = useState(false);
  const [wide, setWide] = useState(false);
  const [selected, setSelected] = useState("");
  const [nearest, setNearest] = useState(false);
  const now = useClock();
  useEffect(() => {
    const query = window.matchMedia("(min-width: 900px)");
    const sync = () => setWide(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  const minute = now === null ? 0 : Math.floor(now / 60000);
  const sorted = useMemo(
    () =>
      foods
        .filter((f) => collectionTime(f) > minute * 60000)
        .sort(
          (a, b) =>
            (nearest
              ? (a.pickup.distanceKm ?? Infinity) -
                (b.pickup.distanceKm ?? Infinity)
              : 0) || earliestCollection(a, b),
        ),
    [foods, nearest, minute],
  );
  const points = useMemo(
    () =>
      sorted.flatMap((f) =>
        f.pickup.approximateCoordinates
          ? [
              {
                id: f.id,
                coordinates: f.pickup.approximateCoordinates,
                label: f.title,
                pinLabel:
                  f.quantity.estimatedMeals.toLocaleString(
                    bn ? "bn-BD" : "en-BD",
                  ) + (bn ? " বেলা" : " meals"),
                description: f.pickup.approximateArea,
                approximate: true,
              },
            ]
          : [],
      ),
    [sorted, bn],
  );
  const focus = sorted.find((f) => f.id === selected);
  const rows = focus
    ? [focus, ...sorted.filter((f) => f.id !== selected)]
    : sorted;
  const title = bn ? "কাছের খাবার" : "Nearby food";
  return (
    <section
      className={styles.nearby}
      aria-label={title}
      data-testid="nearby-food"
    >
      {!wide && (
        <div className={styles.switcher}>
          <button aria-pressed={!map} onClick={() => setMap(false)}>
            <List size={16} />
            {bn ? "তালিকা" : "List"}
          </button>
          <button aria-pressed={map} onClick={() => setMap(true)}>
            <MapPin size={16} />
            {bn ? "মানচিত্র" : "Map"}
          </button>
        </div>
      )}
      {(map || wide) && (
        <div className={styles.mapPane}>
          {points.length ? (
            <LocationMap
              className="h-[275px] min-[900px]:h-[352px]"
              label={bn ? "আনুমানিক পিকআপ এলাকা" : "Approximate pickup areas"}
              points={points}
              selectedId={focus?.id}
              onSelect={setSelected}
            />
          ) : (
            <div className="grid min-h-40 place-items-center rounded-xl bg-emerald-50 p-5 text-sm text-emerald-900">
              <MapPin />
              {bn
                ? "কোনো আনুমানিক পিন পাওয়া যায়নি"
                : "No approximate pins available"}
            </div>
          )}
          <p className="px-2 pt-2 text-xs text-slate-600">
            {bn
              ? "পিনগুলো আনুমানিক। ক্লেইমের পর সম্পূর্ণ ঠিকানা দেখবেন।"
              : "Approximate locations. Claim to see the exact address."}
          </p>
        </div>
      )}
      <div className={styles.foodPane}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{title}</h2>
          <select
            aria-label={bn ? "সাজান" : "Sort food"}
            className="min-h-10 rounded-xl border border-emerald-100 bg-white px-2 text-xs"
            value={nearest ? "near" : "time"}
            onChange={(e) => {
              setNearest(e.target.value === "near");
              setSelected("");
            }}
          >
            <option value="time">{bn ? "সময় কম আগে" : "Soonest first"}</option>
            <option value="near">{bn ? "নিকটতম আগে" : "Nearest first"}</option>
          </select>
        </div>
        {rows.slice(0, map && !wide ? 1 : 3).map((food) => {
          const minutes =
            now === null
              ? null
              : Math.max(0, Math.ceil((collectionTime(food) - now) / 60000));
          return (
            <Link
              key={food.id}
              href={ROUTES.ngo.donation(food.id)}
              className={styles.foodRow}
              data-selected={focus?.id === food.id}
            >
              <span className="relative aspect-square overflow-hidden rounded-xl">
                <DonationPhoto
                  donation={food}
                  hideSampleBadge
                  fill
                  sizes="80px"
                  className="object-cover"
                />
              </span>
              <span className="grid min-w-0 gap-1">
                <strong className="truncate">{food.title}</strong>
                <small className="truncate text-slate-600">
                  {n(food.quantity.estimatedMeals)}{" "}
                  {bn ? "বেলার খাবার" : "meals"} ·{" "}
                  {food.pickup.distanceKm !== undefined
                    ? "~" + n(food.pickup.distanceKm) + (bn ? " কিমি" : " km")
                    : food.pickup.approximateArea}
                </small>
                {minutes !== null && (
                  <small className={styles.time} data-urgent={minutes <= 30}>
                    <Clock3 size={13} />
                    {n(minutes)} {bn ? "মিনিট বাকি" : "min left"}
                  </small>
                )}
              </span>
              <ArrowRight className="text-emerald-800" size={18} />
            </Link>
          );
        })}
        {!rows.length && (
          <p className="py-4 text-sm text-slate-600">
            {bn
              ? "এখন আপনার ক্যাটাগরির কোনো খাবার নেই।"
              : "No matching food is available right now."}
          </p>
        )}
        <Link
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-emerald-800"
          href={ROUTES.ngo.discover}
        >
          {bn ? "সব খাবার দেখুন" : "Browse all food"} <ArrowRight size={15} />
        </Link>
      </div>
    </section>
  );
}
