"use client";
import { useLanguage } from "@/lib/i18n/language-context";
import { RescueBoard, type WaitingPosts } from "./rescue-board";
import { DemoBadge } from "@/components/ui/demo-badge";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ArrowUpRight, Download, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { downloadCsv } from "@/lib/export-csv";
import { useUiText } from "@/lib/i18n/use-ui-text";
import type {
  AdminAccount,
  AdminPage,
  AdminReport,
  AdminRescue,
} from "@/lib/db/admin";
import { UserControlLinks } from "./admin-users";
import { AccountDialog, ReportDialog, RescueDialog } from "./admin-dialogs";
import {
  Empty,
  Feedback,
  labels,
  Pager,
  Status,
  useAdminDate,
  useAdminQuery,
} from "./admin-shared";
import s from "./admin.module.css";

const statusOptions = {
  accounts: ["PENDING", "REJECTED"],
  rescues: [
    "ACTIVE",
    "RESERVED",
    "ASSIGNED",
    "PICKED_UP",
    "DELIVERED",
    "DISPUTED",
    "DISTRIBUTED",
    "CANCELLED",
    "EXPIRED",
    "ALL",
  ],
  reports: ["OPEN", "SUBMITTED", "UNDER_REVIEW", "RESOLVED", "CLOSED", "ALL"],
};
const filterLabels: Record<string, string> = {
  ALL: "All statuses",
  ACTIVE: "Active rescues",
  OPEN: "Open reports",
};
export function AdminListView({
  kind,
}: {
  kind: "accounts" | "rescues" | "reports";
}) {
  const tx = useUiText();
  const date = useAdminDate();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState(() => {
    const requested = searchParams.get("status") || "";
    return statusOptions[kind].includes(requested)
      ? requested
      : statusOptions[kind][0];
  });
  const [role, setRole] = useState("ALL");
  const [page, setPage] = useState(1);
  const url = `/api/admin/${kind}?${new URLSearchParams({ q, status, ...(kind==="rescues"&&status==="ACTIVE"?{board:"1"}:{}), page: String(page), ...(kind === "accounts" ? { role } : {}) })}`;
  const query =
    useAdminQuery<AdminPage<AdminAccount | AdminRescue | AdminReport> & {waiting?:WaitingPosts}>(url);
  const [account, setAccount] = useState("");
  const [report, setReport] = useState("");
  const [rescue, setRescue] = useState<AdminRescue>();
  const [saved, setSaved] = useState(false);
  const bn = useLanguage().language === "bn";
  const [exportMessage, setExportMessage] = useState("");
  const [exporting, setExporting] = useState(false);
  const onSaved = () => {
    query.refresh();
    setSaved(true);
  };
  const rows = query.data?.items || [];
  const queue = kind!=="rescues";
  const selectedId = account || report;
  const preview = selectedId ? rows.find(row=>row.id===selectedId) : rows[0];
  const showBoard = kind==="rescues" && status==="ACTIVE";
  const waiting = query.data?.waiting??[];

  async function handleExportCsv() {
    if (kind === "accounts") return;
    setExporting(true);
    setExportMessage("");
    try {
      const all: (AdminRescue | AdminReport)[] = [];
      let expected: number | undefined;
      for (let page = 1; ; page++) {
        const params = new URLSearchParams({ q, status, page: String(page), pageSize: "500" });
        const res = await fetch(`/api/admin/${kind}?${params}`, { cache: "no-store" });
        if (!res.ok) throw Error();
        const batch = await res.json() as AdminPage<AdminRescue | AdminReport>;
        expected ??= batch.total;
        if (batch.total !== expected || batch.page !== page || !batch.items.length) throw Error();
        all.push(...batch.items);
        if (all.length >= expected) break;
      }
      if (all.length !== expected || new Set(all.map(item => item.id)).size !== expected) throw Error();
      if (kind === "rescues") {
        const items = all as AdminRescue[];
        downloadCsv(
          `sharebite-admin-rescues-${status.toLowerCase()}`,
          ["Rescue ID", "Title", "Donor", "NGO", "Meals", "Status", "Route Stage", "Volunteer", "Pickup Address", "Delivery Address", "Created At"],
          items.map((item) => [
            item.id,
            item.title,
            item.donor,
            item.ngo,
            item.meals,
            item.status,
            item.routeStage,
            item.volunteer || "",
            item.pickupAddress || "",
            item.deliveryAddress || "",
            item.createdAt,
          ]),
        );
      } else {
        const items = all as AdminReport[];
        downloadCsv(
          `sharebite-admin-reports-${status.toLowerCase()}`,
          ["Report ID", "Type", "Donation Title", "Severity", "Status", "Blocks Rescue", "Reporter", "Role", "Created At"],
          items.map((item) => [
            item.id,
            item.type,
            item.title,
            item.severity,
            item.status,
            item.blocksRescue ? "Yes" : "No",
            item.reporter,
            item.reporterRole,
            item.createdAt,
          ]),
        );
      }
      setExportMessage(bn ? `${all.length}টি রেকর্ড ডাউনলোড হয়েছে` : `Downloaded ${all.length} records`);
    } catch {
      setExportMessage(bn ? "সম্পূর্ণ তালিকা পাওয়া যায়নি। আবার CSV ডাউনলোড করুন।" : "Could not export the full list. Please retry Export CSV.");
    } finally {
      setExporting(false);
    }
  }
  return (
    <>
      {kind === "accounts" && <><UserControlLinks current="verifications"/><p className={s.userIntro}>{tx("Approve or reject new accounts here. Use All Users to ban, unblock or delete an account.")}</p></>}
      <section className={s.panel}>
        <form
          className={s.filters}
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setQ(search.trim());
          }}
        >
          <Input
            label={tx("Search")}
            leftIcon={<Search size={17} />}
            placeholder={
              kind === "accounts"
                ? "Name, organization or email"
                : kind === "rescues"
                  ? "Food title or NGO"
                  : "Food title or report details"
            }
            maxLength={120}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <label className={s.field}>
            {tx("Status")}
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              {statusOptions[kind].map((value) => (
                <option key={value} value={value}>
                  {tx(filterLabels[value] || labels[value])}
                </option>
              ))}
            </select>
          </label>
          {kind === "accounts" && (
            <label className={s.field}>
              {tx("Role")}
              <select
                value={role}
                onChange={(e) => {
                  setRole(e.target.value);
                  setPage(1);
                }}
              >
                {["ALL", "DONOR", "NGO", "VOLUNTEER"].map((value) => (
                  <option key={value} value={value}>
                    {tx(value === "ALL" ? "All roles" : labels[value])}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Button type="submit" variant="outline">
            {tx("Search")}
          </Button>
          {kind !== "accounts" && rows.length > 0 && (
            <Button
              type="button"
              variant="outline"
              leftIcon={<Download size={16} />}
              disabled={exporting}
              onClick={() => void handleExportCsv()}
            >
              {exporting ? (bn ? "প্রস্তুত হচ্ছে…" : "Exporting…") : tx("Export CSV")}
            </Button>
          )}
        </form>
        {exportMessage && <p role="status" className="p-3 text-sm">{exportMessage}</p>}
        {saved && (
          <p role="status" className={s.success}>
            {tx("Review saved successfully.")}
          </p>
        )}
        <Feedback query={query} />
        <div className={queue?s.caseWorkspace:undefined} data-kind={kind}>
        <div className="min-w-0">
        {query.data && (
          <>
            {showBoard && (rows.length || waiting.length) ? (
              <RescueBoard rescues={rows as AdminRescue[]} waiting={waiting} review={setRescue}/>
            ) : rows.length ? (
              <table className={queue?s.table+" "+s.queueTable:s.table}>
                <caption className="sr-only">
                  {tx(
                    kind === "accounts"
                      ? "Account verification queue"
                      : kind === "rescues"
                        ? "Rescue records"
                        : "Incident reports",
                  )}
                </caption>
                <thead>
                  <tr>
                    <th>
                      {tx(
                        kind === "accounts"
                          ? "Account"
                          : kind === "rescues"
                            ? "Rescue"
                            : "Report",
                      )}
                    </th>
                    <th>
                      {tx(
                        kind === "accounts"
                          ? "Role"
                          : kind === "rescues"
                            ? "Destination"
                            : "Severity",
                      )}
                    </th>
                    <th>{tx("Status")}</th>
                    <th>{tx(kind === "accounts" ? "Joined" : "Created")}</th>
                    <th>
                      <span className="sr-only">{tx("Action")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                  <tr key={row.id} data-current={preview===row}>
                      <td>
                        {"email" in row ? (
                          <>
                            <strong>{row.displayName}</strong>
                            <small>{row.organization || row.email}</small>
                            {!row.isActive && (
                              <small>{tx("Inactive account")}</small>
                            )}
                          </>
                        ) : "donor" in row ? (
                          <>
                            <strong>{row.title}<DemoBadge show={row.isDemo} /></strong>
                            <small>
                              {row.donor} ·{" "}
                              {tx("{0} estimated meals", row.meals)}
                            </small>
                          </>
                        ) : (
                          <>
                            <strong>{tx(labels[row.type])}</strong>
                            <small>{row.title}</small>
                          </>
                        )}
                      </td>
                      <td>
                        {"email" in row ? (
                          <span className={s.rolePill}>
                            {tx(labels[row.role])}
                          </span>
                        ) : "donor" in row ? (
                          row.ngo
                        ) : (
                          <Status value={row.severity} />
                        )}
                      </td>
                      <td>
                        <Status value={row.status} />
                      </td>
                      <td>
                        <time dateTime={row.createdAt}>
                          {date(row.createdAt)}
                        </time>
                      </td>
                      <td>
                        <button
                          className={s.rowAction}
                          aria-label={tx(
                            "Review {0}",
                            "email" in row ? row.displayName : row.title,
                          )}
                          onClick={() =>
                            "email" in row
                              ? setAccount(row.id)
                              : "donor" in row
                                ? setRescue(row)
                                : setReport(row.id)
                          }
                        >
                          {tx(
                            "email" in row || "type" in row
                              ? "Review"
                              : "Details",
                          )}
                          <ArrowUpRight size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty>{tx("No records match these filters.")}</Empty>
            )}
            <Pager
              page={page}
              pageSize={query.data.pageSize}
              total={query.data.total}
              onPage={setPage}
            />
          </>
        )}
        </div>
        {queue && !selectedId && preview && <aside className={s.casePreview}>
          <p>{tx(kind==="accounts"?"Account verification":"Report review")}</p>
          <h2>{"email" in preview?preview.displayName:preview.title}</h2>
          <Status value={preview.status}/>
          {"email" in preview ? <p>{tx(labels[preview.role])} · {preview.organization||preview.email}</p> :
            "type" in preview && <p>{tx(labels[preview.type])} · {tx(labels[preview.severity])}</p>}
          <p>{tx("Review evidence before saving a decision.")}</p>
          <button type="button" onClick={()=>kind==="accounts"?setAccount(preview.id):setReport(preview.id)}>{tx("Review")} →</button>
        </aside>}
      {account && (
        <AccountDialog key={account} docked
          id={account}
          onClose={() => setAccount("")}
          onSaved={onSaved}
        />
      )}
      {report && (
        <ReportDialog key={report} docked
          id={report}
          onClose={() => setReport("")}
          onSaved={onSaved}
        />
      )}
        </div>
      </section>
      {rescue && (
        <RescueDialog
          rescue={rescue}
          onClose={() => setRescue(undefined)}
          onSaved={onSaved}
        />
      )}
    </>
  );
}
