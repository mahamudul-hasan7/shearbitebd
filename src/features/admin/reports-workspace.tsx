"use client";

import { GlideTabs } from "@/components/motion/glide-tabs";
import Link from "next/link";
import { useDesktop } from "@/lib/hooks/use-desktop";
import { Search, Send } from "lucide-react";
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

type AdminTicket = SupportTicketRow & {
  requester: { displayName: string; role: string; email?: string };
};
type PageData = { tickets: AdminTicket[]; total: number; pageSize: number };
const tabClass = (active: boolean) =>
  "inline-flex min-h-11 items-center justify-center rounded-xl px-3 py-2 text-center text-sm font-semibold " +
  (active ? "bg-emerald-800 text-white" : "text-slate-700 hover:bg-emerald-50");

export function ReportsWorkspace({ activeTab }: { activeTab: "reports" | "support" | "analytics" }) {
  const tx = useUiText();
  return (
    <>
      <GlideTabs
        as="nav"
        tone="admin"
        aria-label={tx("Reports and support")}
        className={styles.reportTabs}
      >
        <Link
          className={tabClass(activeTab === "reports")}
          aria-current={activeTab === "reports" ? "page" : undefined}
          href={ROUTES.admin.reports}
        >
          {tx("Rescue reports")}
        </Link>
        <Link
          className={tabClass(activeTab === "support")}
          aria-current={activeTab === "support" ? "page" : undefined}
          href={supportInbox}
        >
          {tx("Support requests")}
        </Link>
        <Link
          className={tabClass(activeTab === "analytics")}
          aria-current={activeTab === "analytics" ? "page" : undefined}
          href={`${ROUTES.admin.reports}?tab=analytics`}
        >
          {tx("Analytics")}
        </Link>
      </GlideTabs>
      {activeTab === "support" ? (
        <SupportInbox />
      ) : activeTab === "analytics" ? (
        <AnalyticsPanel />
      ) : (
        <AdminListView kind="reports" />
      )}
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
  const wide = useDesktop();
  const [focused, focus] = useState("");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState("");
  const [reply, setReply] = useState("");
  const query = useAdminQuery<PageData>(
    `/api/admin/support?q=${encodeURIComponent(q)}&status=${resolved ? "resolved" : "pending"}&page=${page}${recovery ? "&category=RECOVERY" : ""}`,
  );

  const active = query.data?.tickets.find((t) => t.id === focused) || query.data?.tickets[0];
  const editing = !!selected && !!reply.trim();

  function clearEditor() {
    setError("");
    setSelected("");
    setReply("");
  }

  async function resolve(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    if (busy || selected !== id || !reply.trim()) return;
    const contacted = new FormData(event.currentTarget).has("contacted");
    setBusy(true);
    setError("");
    setSaved("");
    try {
      await apiRequest("/api/admin/support", {
        method: "PATCH",
        body: JSON.stringify({ id: selected, reply: reply.trim(), contacted }),
      });
      setSaved(selected);
      clearEditor();
      if (page > 1 && query.data?.tickets.length === 1) setPage(page - 1);
      window.dispatchEvent(new Event("sharebite:admin-refresh"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not send the reply.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.panel} aria-label={tx("Support requests")}>
      <div className={styles.boardHeader}>
        <form
          className={styles.ticketSearch}
          onSubmit={(e) => {
            e.preventDefault();
            if (busy || editing) return;
            setPage(1);
            setQ(search.trim());
          }}
        >
          <input
            type="search"
            maxLength={100}
            value={search}
            disabled={busy || editing}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={tx("Search requests")}
            placeholder={tx("Search requests")}
          />
          <button type="submit" disabled={busy || editing} aria-label={tx("Search")}>
            <Search size={18} />
          </button>
        </form>
        <button
          type="button"
          disabled={busy || editing}
          data-squash=""
          aria-pressed={recovery}
          className={tabClass(recovery)}
          onClick={() => {
            clearEditor();
            setPage(1);
            setRecovery((value) => !value);
          }}
        >
          {tx("Recovery only")}
        </button>
        <GlideTabs tone="admin" className={styles.pills}>
          {[false, true].map((value) => (
            <button
              key={String(value)}
              type="button"
              aria-pressed={resolved === value}
              className={tabClass(resolved === value)}
              disabled={busy || editing}
              onClick={() => {
                clearEditor();
                setSaved("");
                setPage(1);
                setResolved(value);
              }}
            >
              {tx(value ? "Resolved" : "Pending")}
            </button>
          ))}
        </GlideTabs>
      </div>
      <Feedback query={query} />
      {saved && (
        <p role="status" className="px-4 pb-3 text-sm font-semibold text-emerald-800">
          {tx("Reply sent · {0}", saved)}
        </p>
      )}
      {query.data && (
        <>
          {!query.data.tickets.length && <Empty>{tx("No requests in this list.")}</Empty>}
          <div className={styles.ticketGrid}>
            {wide && !!active && (
              <div className={styles.choices}>
                {query.data.tickets.map((ticket) => (
                  <button
                    type="button"
                    key={ticket.id}
                    aria-pressed={active === ticket}
                    disabled={busy || editing}
                    onClick={() => {
                      clearEditor();
                      focus(ticket.id);
                    }}
                  >
                    <span className={styles.tileIcon}>{ticket.requester.displayName.slice(0, 1)}</span>
                    <span>
                      <strong>{ticket.requester.displayName}</strong>
                      <small>
                        {ticket.category === "RECOVERY" ? tx(ticket.subject) : ticket.subject}
                      </small>
                    </span>
                    <time>{date(ticket.createdAt)}</time>
                  </button>
                ))}
              </div>
            )}
            <ul className={styles.conversations}>
              {query.data.tickets
                .filter((ticket) => !wide || ticket === active)
                .map((ticket) => (
                  <li
                    key={ticket.id}
                    className="grid min-w-0 gap-2 p-4 text-sm text-slate-700 [overflow-wrap:anywhere] sm:p-5"
                  >
                    <div className="flex flex-wrap justify-between gap-2 text-xs font-semibold text-slate-600">
                      <span>
                        {ticket.id} · {tx(ticket.category)}
                      </span>
                      <time dateTime={ticket.createdAt}>{date(ticket.createdAt)}</time>
                    </div>
                    <h2 className="text-base font-bold text-slate-950">
                      {ticket.category === "RECOVERY" ? tx(ticket.subject) : ticket.subject}
                    </h2>
                    {ticket.category === "RECOVERY" && (
                      <p className="font-semibold">{ticket.requester.email}</p>
                    )}
                    <p className="text-xs">
                      {ticket.requester.displayName} · {tx(ticket.requester.role)}
                    </p>
                    {ticket.referenceId && (
                      <p>
                        {tx("Reference")} · {ticket.referenceId}
                      </p>
                    )}
                    <p className={styles.message}>
                      {ticket.category === "RECOVERY" ? tx(ticket.message) : ticket.message}
                    </p>
                    {ticket.resolvedAt ? (
                      <div className="rounded-xl bg-emerald-50 p-3 text-emerald-950">
                        <strong>
                          {tx("Admin reply")} · {date(ticket.resolvedAt)}
                        </strong>
                        <p className="mt-1 whitespace-pre-wrap">{ticket.reply}</p>
                      </div>
                    ) : wide || selected === ticket.id ? (
                      <form className={styles.composer} onSubmit={(e) => resolve(e, ticket.id)}>
                        {ticket.category === "RECOVERY" && (
                          <label className="flex items-start gap-2 rounded-xl bg-amber-50 p-3">
                            <input type="checkbox" required name="contacted" className="mt-1" />
                            {tx(
                              "I contacted the account holder through a verified channel. Never include passwords or codes in a reply.",
                            )}
                          </label>
                        )}
                        <Textarea
                          label={tx("Your reply")}
                          rows={3}
                          required
                          maxLength={1500}
                          disabled={busy}
                          value={selected === ticket.id ? reply : ""}
                          onChange={(event) => {
                            setSelected(ticket.id);
                            focus(ticket.id);
                            setReply(event.target.value);
                          }}
                        />
                        {error && <Alert tone="danger" title={tx(error)} />}
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="submit"
                            leftIcon={<Send size={16} />}
                            disabled={busy || selected !== ticket.id || !reply.trim()}
                          >
                            {tx(busy ? "Sending…" : "Reply and resolve")}
                          </Button>
                          {(!wide || selected === ticket.id) && (
                            <Button
                              type="button"
                              variant="outline"
                              disabled={busy}
                              onClick={(e) => {
                                e.currentTarget.form?.reset();
                                clearEditor();
                              }}
                            >
                              {tx("Cancel")}
                            </Button>
                          )}
                        </div>
                      </form>
                    ) : (
                      <Button
                        type="button"
                        className="justify-self-start"
                        size="sm"
                        variant="outline"
                        disabled={editing || busy}
                        onClick={() => {
                          focus(ticket.id);
                          setSelected(ticket.id);
                          setSaved("");
                        }}
                      >
                        {tx("Reply")}
                      </Button>
                    )}
                  </li>
                ))}
            </ul>
          </div>
          {query.data.total > query.data.pageSize && !editing && (
            <Pager
              page={page}
              pageSize={query.data.pageSize}
              total={query.data.total}
              onPage={(next) => {
                if (!busy) {
                  clearEditor();
                  setPage(next);
                }
              }}
            />
          )}
        </>
      )}
    </section>
  );
}
