"use client";

import { useEffect, useId, useState } from "react";
import { Award, Check, LockKeyhole, Trophy } from "lucide-react";
import { DashboardDisclosure } from "@/components/dashboard/dashboard-ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useMockAuth } from "@/features/auth/mock-auth";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { apiRequest } from "@/services/http";
import { MILESTONES, type Achievements } from "./achievements";

export function CommunityAchievements({ compact = false }: { compact?: boolean } = {}) {
  const { session } = useMockAuth();
  return session ? <AchievementsPanel key={session.id} compact={compact} /> : null;
}

function AchievementsPanel({compact}: {compact: boolean}) {
  const tx = useUiText();
  const { language } = useLanguage();
  const locale = language === "bn" ? "bn-BD" : "en-BD";
  const number = (value: number) => value.toLocaleString(locale);
  const heading = useId();
  const progressLabel = useId();
  const [data, setData] = useState<Achievements>();
  const [failed, setFailed] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let pending: AbortController | undefined;
    function refresh() {
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      const endpoint = leaderboardOpen ? "/api/achievements?leaderboard=1" : "/api/achievements";
      void apiRequest<Achievements>(endpoint, { signal: controller.signal }).then(result => {
        if (controller.signal.aborted) return;
        setData(result);
        setFailed(false);
      }).catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      pending?.abort();
      window.removeEventListener("focus", refresh);
    };
  }, [leaderboardOpen, retry]);

  const next = MILESTONES.find(milestone => data && data.completedRescues < milestone.target);
  const board = data?.leaderboard;
  const showPersonalRank = board?.yourEntry && !board.entries.some(entry => entry.isYou);

  return (
    <section aria-labelledby={heading} data-testid="community-achievements" className="space-y-3">
      <Card className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--role-soft)] text-[var(--role-ink)]">
              <Award size={21} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 id={heading} className="font-heading text-lg font-semibold text-ink-900">{tx("Rescue achievements")}</h2>
              <p className="text-xs text-muted-600">{tx("Earn credit when an NGO records the completed distribution.")}</p>
            </div>
          </div>
          {data && <p className="text-sm font-semibold text-[var(--role-ink)]" data-testid="achievement-total">
            {tx("{0} completed rescues", number(data.completedRescues))}
          </p>}
        </div>
        {!data && !failed && <p role="status" className="text-sm text-muted-600">{tx("Loading achievements…")}</p>}
        {failed && (
          <div className="flex flex-wrap items-center gap-2">
            <p role="status" className="text-sm text-muted-600">{tx("Achievements could not refresh.")}</p>
            <Button variant="outline" size="sm" onClick={() => setRetry(value => value + 1)}>{tx("Retry")}</Button>
          </div>
        )}
        {data && (
          <>
            {data.demo && <p className="text-xs font-medium text-muted-600">{tx("Demo activity is excluded from achievements and rankings.")}</p>}
            {next ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                  <p id={progressLabel} className="font-semibold text-ink-900">{tx("Next badge · {0}", tx(next.label))}</p>
                  <p className="text-muted-600">{tx("{0} of {1} rescues", number(data.completedRescues), number(next.target))}</p>
                </div>
                <div role="progressbar" aria-labelledby={progressLabel} aria-valuemin={0} aria-valuemax={next.target}
                  aria-valuenow={data.completedRescues} className="h-2 overflow-hidden rounded-full bg-[var(--line)]">
                  <div className="h-full rounded-full bg-[var(--role-accent)]"
                    style={{ width: `${data.completedRescues / next.target * 100}%` }} />
                </div>
              </div>
            ) : <p className="text-sm font-semibold text-[var(--role-ink)]">{tx("All rescue milestones reached.")}</p>}
            <BadgeList compact={compact} title={tx("Rescue badges")}>
            <ul className="grid grid-cols-[repeat(auto-fit,minmax(145px,1fr))] gap-2" aria-label={tx("Rescue badges")}>
              {MILESTONES.map(({ target, label }) => {
                const earned = data.completedRescues >= target;
                const Icon = earned ? Check : LockKeyhole;
                return (
                  <li key={target} data-earned={earned}
                    className="flex min-w-0 items-start gap-2 rounded-xl border border-[var(--line)] p-3 data-[earned=true]:bg-[var(--role-soft)]">
                    <Icon size={15} className="mt-0.5 shrink-0 text-[var(--role-ink)]" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold leading-snug text-ink-900">{tx(label)}</p>
                      <p className="mt-0.5 text-xs leading-snug text-muted-600">
                        {earned ? tx("Earned") : tx("Locked · {0} rescues", number(target))}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul></BadgeList>
          </>
        )}
      </Card>
      <DashboardDisclosure title="Monthly leaderboard" icon={Trophy}
        data-testid="achievement-leaderboard" onToggle={event => setLeaderboardOpen(event.currentTarget.open)}>
        {leaderboardOpen && (
          <div className="space-y-3 py-3">
            {!board && !failed && <p role="status" className="text-sm text-muted-600">{tx("Loading rankings…")}</p>}
            {!board && failed && <p className="text-sm text-muted-600">{tx("Rankings are temporarily unavailable.")}</p>}
            {board && <>
              <p className="text-sm font-semibold text-ink-900">
                {new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "Asia/Dhaka" }).format(new Date(board.monthStart))}
              </p>
              <p className="text-xs text-muted-600">{tx("Top 10 in your role by completed rescues this month. Names are private.")}</p>
              {board.entries.length ? (
                <ol className="space-y-1.5">
                  {board.entries.map((entry, index) => (
                    <li key={index} data-you={entry.isYou}
                      className="grid grid-cols-[auto_1fr_auto] items-center gap-2 rounded-lg px-2.5 py-2 text-sm data-[you=true]:bg-[var(--role-soft)] data-[you=true]:font-semibold">
                      <span className="tabular-nums text-[var(--role-ink)]">#{number(entry.rank)}</span>
                      <span>{tx(entry.isYou ? "Your position" : "Community member")}</span>
                      <span className="tabular-nums">{number(entry.rescues)}<span className="sr-only"> {tx("completed rescues")}</span></span>
                    </li>
                  ))}
                </ol>
              ) : <p className="text-sm text-muted-600">{tx("No ranked rescues this month yet.")}</p>}
              {showPersonalRank && board.yourEntry && <p className="text-sm font-semibold text-[var(--role-ink)]">
                {tx("Your position · #{0} with {1} completed rescues", number(board.yourEntry.rank), number(board.yourEntry.rescues))}
              </p>}
              {!board.yourEntry && !data?.demo && <p className="text-xs text-muted-600">{tx("Your first completed rescue this month earns a rank.")}</p>}
            </>}
          </div>
        )}
      </DashboardDisclosure>
    </section>
  );
}

function BadgeList({compact,title,children}:{compact:boolean;title:string;children:React.ReactNode}) {
  if(!compact) return children;
  return <details><summary className="cursor-pointer py-2 font-semibold text-[var(--role-ink)]">{title}</summary>{children}</details>
}
