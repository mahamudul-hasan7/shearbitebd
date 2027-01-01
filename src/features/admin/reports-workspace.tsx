"use client";

import { GlideTabs } from "@/components/motion/glide-tabs";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { ROUTES } from "@/lib/routes";
import { supportInbox, type SupportTicketRow } from "@/lib/support";
import { apiRequest } from "@/services/http";
import { AdminListView } from "./admin-lists";
import { AnalyticsPanel } from "./analytics-panel";
import { Empty, Feedback, Pager, useAdminDate, useAdminQuery } from "./admin-shared";
import styles from "./admin.module.css";

type AdminTicket = SupportTicketRow & { requester: { displayName: string; role: string; email?: string } };
type PageData = { tickets: AdminTicket[]; total: number; pageSize: number };
const tabClass = (active: boolean) =>
  "inline-flex min-h-11 items-center justify-center rounded-xl px-3 py-2 text-center text-sm font-semibold " +
  (active ? "bg-emerald-800 text-white" : "text-slate-700 hover:bg-emerald-50");

export function ReportsWorkspace({ activeTab }: { activeTab: "reports" | "support" | "analytics" }) {
  const tx = useUiText();
  return (
    <>
      <GlideTabs as="nav" tone="admin" aria-label={tx("Reports and support")} className="mb-4 inline-grid grid-cols-3 rounded-2xl border border-white bg-white/80 p-1">
        <Link className={tabClass(activeTab === "reports")} aria-current={activeTab === "reports" ? "page" : undefined} href={ROUTES.admin.reports}>
          {tx("Rescue reports")}
        </Link>
        <Link className={tabClass(activeTab === "support")} aria-current={activeTab === "support" ? "page" : undefined} href={supportInbox}>
          {tx("Support requests")}
        </Link>
        <Link className={tabClass(activeTab === "analytics")} aria-current={activeTab === "analytics" ? "page" : undefined} href={`${ROUTES.admin.reports}?tab=analytics`}>
          {tx("Analytics")}
        </Link>
      </GlideTabs>
      {activeTab === "support" ? <SupportInbox /> : activeTab === "analytics" ? <AnalyticsPanel /> : <AdminListView kind="reports" />}
    </>
  );
}

function SupportInbox() {
  const tx = useUiText();
  const date = useAdminDate();
  const params = useSearchParams();
  const [recovery, setRecovery] = useState(params.get("category") === "RECOVERY");
  const [resolved, setResolved] = useState(false);
  const [page, setPage] = useState(1);
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState("");
  const [reply, setReply] = useState("");
  const query = useAdminQuery<PageData>(`/api/admin/support?status=${resolved ? "resolved" : "pending"}&page=${page}${recovery ? "&category=RECOVERY" : ""}`);

  const editing = query.data?.tickets.some((ticket) => ticket.id === selected && !ticket.resolvedAt);

  function clearEditor() {
    setError("");
    setSelected("");
    setReply("");
  }

  async function resolve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !selected || !reply.trim()) return;
    const contacted = new FormData(event.currentTarget).has("contacted");
    setBusy(true);
    setError("");
    setSaved("");
    try {
      await apiRequest("/api/admin/support", {
        method: "PATCH", body: JSON.stringify({ id: selected, reply: reply.trim(), contacted }),
      });
      setSaved(selected);
      clearEditor();
      if (page > 1 && query.data?.tickets.length === 1) setPage(page - 1);
      else query.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not send the reply.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.panel} aria-label={tx("Support requests")}>
      <div className="flex flex-wrap items-center justify-between gap-2 p-4">
        <button type="button" disabled={busy} data-squash="" aria-pressed={recovery} className={tabClass(recovery)} onClick={()=>{clearEditor();setPage(1);setRecovery(value=>!value);}}>{tx("Recovery only")}</button>
        <GlideTabs tone="admin" className="flex gap-1">
          {[false, true].map((value) => (
            <button key={String(value)} type="button" aria-pressed={resolved === value}
              className={tabClass(resolved === value)} disabled={busy}
              onClick={() => { clearEditor(); setSaved(""); setPage(1); setResolved(value); }}>
              {tx(value ? "Resolved" : "Pending")}
            </button>
          ))}
        </GlideTabs>
      </div>
      <Feedback query={query} />
      {saved && <p role="status" className="px-4 pb-3 text-sm font-semibold text-emerald-800">{tx("Reply sent · {0}", saved)}</p>}
      {query.data && (
        <>
          {!query.data.tickets.length && <Empty>{tx("No requests in this list.")}</Empty>}
          <ul className="divide-y divide-slate-200">
            {query.data.tickets.map((ticket) => (
              <li key={ticket.id} className="grid min-w-0 gap-2 p-4 text-sm text-slate-700 [overflow-wrap:anywhere] sm:p-5">
                <div className="flex flex-wrap justify-between gap-2 text-xs font-semibold text-slate-600">
                  <span>{ticket.id} · {tx(ticket.category)}</span>
                  <time dateTime={ticket.createdAt}>{date(ticket.createdAt)}</time>
                </div>
                <h2 className="text-base font-bold text-slate-950">{ticket.category === "RECOVERY" ? tx(ticket.subject) : ticket.subject}</h2>
                {ticket.category === "RECOVERY" && <p className="font-semibold">{ticket.requester.email}</p>}
                <p className="text-xs">{ticket.requester.displayName} · {tx(ticket.requester.role)}</p>
                {ticket.referenceId && <p>{tx("Reference")} · {ticket.referenceId}</p>}
                <p className="whitespace-pre-wrap leading-6">{ticket.category === "RECOVERY" ? tx(ticket.message) : ticket.message}</p>
                {ticket.resolvedAt ? (
                  <div className="rounded-xl bg-emerald-50 p-3 text-emerald-950">
                    <strong>{tx("Admin reply")} · {date(ticket.resolvedAt)}</strong>
                    <p className="mt-1 whitespace-pre-wrap">{ticket.reply}</p>
                  </div>
                ) : selected === ticket.id ? (
                  <form className="grid gap-3" onSubmit={resolve}>
                    {ticket.category === "RECOVERY" && <label className="flex items-start gap-2 rounded-xl bg-amber-50 p-3"><input type="checkbox" required name="contacted" className="mt-1" />{tx("I contacted the account holder through a verified channel. Never include passwords or codes in a reply.")}</label>}
                    <Textarea label={tx("Your reply")} rows={3} required maxLength={1500} disabled={busy}
                      value={reply} onChange={(event) => setReply(event.target.value)} />
                    {error && <Alert tone="danger" title={tx(error)} />}
                    <div className="flex flex-wrap gap-2">
                      <Button type="submit" disabled={busy || !reply.trim()}>{tx(busy ? "Sending…" : "Reply and resolve")}</Button>
                      <Button type="button" variant="outline" disabled={busy} onClick={clearEditor}>{tx("Cancel")}</Button>
                    </div>
                  </form>
                ) : (
                  <Button type="button" className="justify-self-start" size="sm" variant="outline" disabled={editing || busy}
                    onClick={() => { setSelected(ticket.id); setSaved(""); }}>{tx("Reply")}</Button>
                )}
              </li>
            ))}
          </ul>
          {query.data.total > query.data.pageSize && (
            <Pager page={page} pageSize={query.data.pageSize} total={query.data.total}
              onPage={(next) => { if (!busy) { clearEditor(); setPage(next); } }} />
          )}
        </>
      )}
    </section>
  );
}
