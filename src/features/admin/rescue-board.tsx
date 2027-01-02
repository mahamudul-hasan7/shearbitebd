"use client";
import { useState } from "react";
import { GlideTabs } from "@/components/motion/glide-tabs";
import { List, Map, Package, ChevronRight } from "lucide-react";
import { StopMap } from "./operations-map";
import { PickupUrgency } from "@/components/donation/pickup-urgency";

import { useClock } from "@/lib/hooks/use-clock";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { getUiLocale } from "@/lib/i18n/locale";
import { useDesktop } from "@/lib/hooks/use-desktop";
import type { AdminRescue, adminRescues } from "@/lib/db/admin";
import { Status } from "./admin-shared";
import s from "./admin.module.css";

export type WaitingPosts = NonNullable<Awaited<ReturnType<typeof adminRescues>>["waiting"]>;

const groups = ["Waiting for an NGO", "Waiting for rider", "On the move", "Other stages"];
const stage = (row: AdminRescue) =>
  row.status === "RESERVED" ? 1 : ["ASSIGNED", "PICKED_UP"].includes(row.status) ? 2 : 3;

export function RescueBoard({
  rescues,
  waiting,
  review,
}: {
  rescues: AdminRescue[];
  waiting: WaitingPosts;
  review: (row: AdminRescue) => void;
}) {
  const tx = useUiText(),
    wide = useDesktop(),
    now = useClock();
  const [map, showMap] = useState(true);
  const [id, select] = useState("");
  const [filter, filterBy] = useState(-1);
  const cards = [
    ...waiting.map((item) => ({ key: "food-" + item.id, group: 0, deadline: item.cutoff, item })),
    ...rescues.map((row) => ({
      key: row.id,
      group: stage(row),
      deadline: ["RESERVED", "ASSIGNED"].includes(row.status)
        ? Math.min(Date.parse(row.deadline), Date.parse(row.pickupEnd))
        : Infinity,
      row,
    })),
  ].sort((a, b) => a.deadline - b.deadline);
  const visible = cards.filter((c) => filter === -1 || filter === c.group);
  const selected = visible.find((c) => c.key === id) || visible[0];
  const list = visible.map((card) => {
    const minutes =
      Number.isFinite(card.deadline) && now
        ? Math.max(0, Math.ceil((card.deadline - now) / 60000))
        : undefined;
    const row = "row" in card ? card.row : null;
    const data = "item" in card ? card.item : null;
    return {
      group: card.group,
      element: (
        <article
          key={card.key}
          data-urgent={minutes !== undefined && minutes > 0 && minutes <= 30}
          className={s.rescueTicket}
        >
          {!wide && <p className="font-bold">{tx(groups[card.group])}</p>}
          <h3>{row?.title ?? data?.title}</h3>
          <p>
            {tx("{0} estimated meals", row?.meals ?? data?.meals ?? 0)} · {row?.pickupArea ?? data?.area}
          </p>
          {minutes !== undefined && <PickupUrgency cutoff={card.deadline} />}
          {minutes !== undefined && (
            <strong>
              {minutes
                ? tx("Pickup time left: {0} min", minutes.toLocaleString(getUiLocale()))
                : tx("Pickup window ended")}
            </strong>
          )}
          {row && (
            <>
              <p>
                {row.donor} → {row.ngo}
              </p>
              <Status value={row.status} />
              <button type="button" aria-label={tx("Review {0}", row.title)} onClick={() => review(row)}>
                {tx("Details")} →
              </button>
            </>
          )}
          {data && (
            <details>
              <summary>{tx("Review")}</summary>
              <p>
                {tx(
                  "Pickup by {0}",
                  new Date(data.cutoff).toLocaleString(getUiLocale(), { timeZone: "Asia/Dhaka" }),
                )}
              </p>
              <p>
                {tx("Donation reference")} · {data.id}
              </p>
            </details>
          )}
        </article>
      ),
    };
  });
  return (
    <div data-testid="rescue-board">
      <div className={s.boardHeader}>
        <GlideTabs tone="admin" className={s.pills}>
          {["All", ...groups].map((label, i) => (
            <button
              type="button"
              key={label}
              aria-pressed={filter === i - 1}
              onClick={() => filterBy(i - 1)}
            >
              {tx(label)} ·{" "}
              {(i === 0 ? cards.length : cards.filter((c) => c.group === i - 1).length).toLocaleString(
                getUiLocale(),
              )}
            </button>
          ))}
        </GlideTabs>
        <GlideTabs tone="admin" className={s.pills}>
          <button type="button" onClick={() => showMap(true)} aria-pressed={map}>
            <Map size={16} />
            {tx("Map")}
          </button>
          <button type="button" onClick={() => showMap(false)} aria-pressed={!map}>
            <List size={16} />
            {tx("List")}
          </button>
        </GlideTabs>
      </div>
      {!selected ? (
        <p className={s.noPin}>{tx("No records match these filters.")}</p>
      ) : map ? (
        <div className={s.rescueSplit}>
          <div className={s.choices}>
            {visible.map((card) => {
              const item = "row" in card ? card.row : card.item;
              return (
                <button
                  key={card.key}
                  type="button"
                  aria-pressed={selected.key === card.key}
                  onClick={() => select(card.key)}
                >
                  <span className={s.tileIcon}>
                    {item.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.photoUrl} alt="" className={s.foodThumb} loading="lazy" />
                    ) : (
                      <Package size={21} />
                    )}
                  </span>
                  <span>
                    <strong>{item.title}</strong>
                    <small>
                      {tx(groups[card.group])} · {"area" in item ? item.area : item.pickupArea}
                    </small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              );
            })}
          </div>
          <section className={s.mapDetail}>
            <h2>{tx("Rescue map")}</h2>
            <StopMap row={"row" in selected ? selected.row : selected.item} />
            {list[visible.indexOf(selected)].element}
          </section>
        </div>
      ) : (
        <div className={s.board}>
          {wide
            ? groups.map((group, index) => {
                const entries = list.filter((x) => x.group === index);
                if (!entries.length && (index === 3 || filter !== -1)) return null;
                return (
                  <section className={s.lane} key={group}>
                    <h2>
                      {tx(group)} · {entries.length.toLocaleString(getUiLocale())}
                    </h2>
                    {entries.map((x) => x.element)}
                  </section>
                );
              })
            : list.map((x) => x.element)}
        </div>
      )}
      <small className="block p-4 text-muted-600">
        {tx("Up to 12 open posts, shown on the first page.")}
      </small>
    </div>
  );
}
