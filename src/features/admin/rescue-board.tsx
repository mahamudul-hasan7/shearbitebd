"use client";
import { PickupUrgency } from "@/components/donation/pickup-urgency";

import { useClock } from "@/lib/hooks/use-clock";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { getUiLocale } from "@/lib/i18n/locale";
import { useDesktop } from "@/lib/hooks/use-desktop";
import type { AdminRescue, adminRescues } from "@/lib/db/admin";
import { DemoBadge } from "@/components/ui/demo-badge";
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
  const list = cards.map((card) => {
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
          <h3>
            {row?.title ?? data?.title}
            {row && <DemoBadge show={row.isDemo} />}
          </h3>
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
    <div data-testid="rescue-board" className={s.board}>
      {wide
        ? groups.map((group, index) => {
            const entries = list.filter((x) => x.group === index);
            if (!entries.length && index === 3) return null;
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
      <small className="col-span-full text-muted-600">
        {tx("Up to 12 open posts, shown on the first page.")}
      </small>
    </div>
  );
}
