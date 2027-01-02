"use client";
import { useState } from "react";
import { ArrowRight, CircleAlert } from "lucide-react";
import { formatQueueAge } from "./queue-age";
import { useClock } from "@/lib/hooks/use-clock";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import type { AdminOverview, AdminRescue } from "@/lib/db/admin";
import { labels } from "./admin-shared";
import s from "./admin.module.css";

export function AttentionQueue({
  data,
  account,
  report,
  rescue,
}: {
  data: AdminOverview;
  account: (id: string) => void;
  report: (id: string) => void;
  rescue: (row: AdminRescue) => void;
}) {
  const tx = useUiText();
  const bn = useLanguage().language === "bn";
  const [all, showAll] = useState(false);
  const [detail, setDetail] = useState("");
  const now = useClock() ?? 0;
  const ago = (when: string) => formatQueueAge(when, now, bn ? "bn" : "en");
  const items: {
    id: string;
    level: number;
    name: string;
    area: string;
    since: string;
    open: () => void;
    note?: string;
  }[] = [];
  for (const row of data.reports)
    items.push({
      id: row.id,
      level: row.blocksRescue || row.severity === "URGENT" ? 0 : 1,
      name: tx(labels[row.type] || row.type),
      area: row.title,
      since: row.createdAt,
      open: () => report(row.id),
    });
  for (const row of data.attentionRescues) {
    const expiring = Math.min(Date.parse(row.deadline), Date.parse(row.pickupEnd)) - now <= 1800000;
    if (!expiring && (row.status !== "RESERVED" || now - Date.parse(row.dispatchSince) < 900000))
      continue;
    items.push({
      id: row.id,
      level: expiring ? 0 : 1,
      name: expiring
        ? bn
          ? "পিকআপ সময় শেষ হচ্ছে"
          : "Pickup expiring"
        : bn
          ? "রাইডার পাওয়া যায়নি"
          : "No rider assigned",
      area: row.pickupArea,
      since: row.dispatchSince,
      open: () => rescue(row),
    });
  }
  for (const row of data.waiting)
    items.push({
      id: row.id,
      level: row.cutoff - now <= 1800000 ? 0 : 1,
      name: bn ? "ক্লেইম হয়নি" : "Waiting for an NGO",
      area: row.area,
      since: row.since,
      open: () => setDetail(detail === row.id ? "" : row.id),
      note:
        row.title +
        " · " +
        (bn ? "সংগ্রহের শেষ সময় " : "Pickup by ") +
        new Date(row.cutoff).toLocaleTimeString(bn ? "bn-BD" : "en-BD", {
          hour: "numeric",
          minute: "2-digit",
          timeZone: "Asia/Dhaka",
        }),
    });
  for (const row of data.accounts)
    items.push({
      id: row.id,
      level: 2,
      name: tx(labels[row.role] || row.role) + (bn ? " যাচাই" : " verification"),
      area: row.organization || row.displayName,
      since: row.createdAt,
      open: () => account(row.id),
    });
  return (
    <section className={s.queue} data-testid="operations-queue">
      <div className={s.queueHeading}>
        <h2>{bn ? "জরুরি কাজ" : "Needs attention"}</h2>
        {items.length > 4 && (
          <button type="button" aria-expanded={all} onClick={() => showAll(!all)}>
            {tx(all ? "Show less" : "View all")} <ArrowRight size={15} />
          </button>
        )}
      </div>
      {items.length === 0 ? (
        <p>{bn ? "আপাতত কোনো কাজ অপেক্ষায় নেই" : "No cases need attention right now."}</p>
      ) : (
        items
          .sort((a, b) => a.level - b.level || Date.parse(a.since) - Date.parse(b.since))
          .slice(0, all ? items.length : 4)
          .map((item) => (
            <div key={item.id}>
              <button
                type="button"
                className={s.task}
                onClick={item.open}
                data-level={item.level}
                aria-expanded={item.note ? detail === item.id : undefined}
              >
                <span>
                  <CircleAlert size={14} />
                  {(bn ? ["জরুরি", "উচ্চ", "সাধারণ"] : ["Urgent", "High", "Normal"])[item.level]}
                </span>
                <strong>{item.name}</strong>
                <small>{item.area}</small>
                <time dateTime={item.since}>{ago(item.since)}</time>
                <b>
                  {bn ? "দেখুন" : "Review"} <ArrowRight size={14} />
                </b>
              </button>
              {detail === item.id && <p className="px-3 py-2 text-sm">{item.note}</p>}
            </div>
          ))
      )}
    </section>
  );
}
