"use client";
import { GlideTabs } from "@/components/motion/glide-tabs";
import Link from "next/link";
import { useState } from "react";
import { useDesktop } from "@/lib/hooks/use-desktop";
import { Search, Mail, Phone, CalendarDays, ShieldCheck, Users, ArrowUpRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { ROUTES } from "@/lib/routes";
import type { ManagedUser, ManagedUserDetail } from "@/lib/db/admin-users";
import type { AdminPage } from "@/lib/db/admin";
import { Empty, Feedback, Pager, Status, labels, useAdminDate, useAdminQuery } from "./admin-shared";
import { UserAccessDialog } from "./user-access-dialog";
import s from "./admin.module.css";

export function UserControlLinks({ current }: { current: "verifications" | "users" }) {
  const tx = useUiText();
  return (
    <GlideTabs as="nav" tone="access" className={s.userTabs} aria-label={tx("User control")}>
      <Link
        href={ROUTES.admin.verifications}
        aria-current={current === "verifications" ? "page" : undefined}
      >
        <ShieldCheck size={19} />
        <span>{tx("Verification Requests")}</span>
      </Link>
      <Link href={ROUTES.admin.users} aria-current={current === "users" ? "page" : undefined}>
        <Users size={19} />
        <span>{tx("All Users")}</span>
      </Link>
    </GlideTabs>
  );
}
export function AdminUsers() {
  const tx = useUiText(),
    date = useAdminDate();
  const [search, setSearch] = useState(""),
    [q, setQ] = useState(""),
    [role, setRole] = useState("ALL"),
    [access, setAccess] = useState("ALL"),
    [page, setPage] = useState(1),
    [selected, setSelected] = useState("");
  const [saved, setSaved] = useState(false);
  const query = useAdminQuery<AdminPage<ManagedUser>>(
    `/api/admin/users?${new URLSearchParams({ q, role, access, page: String(page) })}`,
  );
  const wide = useDesktop();
  const [inspected, inspect] = useState("");
  const person = query.data?.items.find((user) => user.id === inspected) || query.data?.items[0];
  return (
    <>
      <UserControlLinks current="users" />
      <section className={s.panel}>
        <form
          className={s.filters + " " + s.directoryFilters}
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setQ(search.trim());
          }}
        >
          <Input
            aria-label={tx("Search")}
            placeholder={tx("Name, organization, email, phone or ID")}
            rightElement={
              <button className={s.findButton} type="submit" aria-label={tx("Search")}>
                <Search size={18} />
              </button>
            }
            maxLength={120}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <label className={s.field}>
            <span className="sr-only">{tx("Account access")}</span>
            <select
              value={access}
              onChange={(e) => {
                setAccess(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">{tx("All current users")}</option>
              <option value="ACTIVE">{tx("Active")}</option>
              <option value="DEACTIVATED">{tx("Deactivated")}</option>
              <option value="BANNED">{tx("Banned")}</option>
              <option value="DELETED">{tx("Deleted accounts")}</option>
            </select>
          </label>
          <GlideTabs
            tone="admin"
            className={s.pills + " " + s.roleFilter}
            role="group"
            aria-label={tx("Role")}
          >
            {["ALL", "DONOR", "NGO", "VOLUNTEER"].map((r) => (
              <button
                type="button"
                key={r}
                aria-pressed={role === r}
                onClick={() => {
                  setRole(r);
                  setPage(1);
                }}
              >
                {tx(r === "ALL" ? "All" : labels[r])}
              </button>
            ))}
          </GlideTabs>
        </form>
        {saved && (
          <p className={s.success} role="status">
            {tx("Account access updated.")}
          </p>
        )}
        <Feedback query={query} />
        {query.data && (
          <>
            {query.data.items.length ? (
              <div className={s.peopleWorkspace}>
                <table className={`${s.table} ${s.usersTable}`}>
                  <thead>
                    <tr>
                      <th>{tx("User")}</th>
                      <th>{tx("Role")}</th>
                      <th>{tx("Account access")}</th>
                      <th>{tx("Verification")}</th>
                      <th>{tx("Joined")}</th>
                      <th>
                        <span className="sr-only">{tx("Actions")}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {query.data.items.map((user) => (
                      <tr key={user.id} data-current={user === person}>
                        <td>
                          {user.access === "DELETED" ? (
                            <>
                              <strong>{tx("Deleted account")}</strong>
                              <small className="break-all">ID · {user.id}</small>
                            </>
                          ) : (
                            <>
                              <button
                                className={s.personName}
                                type="button"
                                aria-label={tx("View user details") + " · " + user.displayName}
                                aria-pressed={person === user}
                                onClick={() => {
                                  inspect(user.id);
                                  if (!wide) setSelected(user.id);
                                }}
                              >
                                <span aria-hidden="true">{user.displayName.slice(0, 1)}</span>
                                {user.displayName}
                              </button>
                              <small>{user.organization}</small>
                              {!wide && <small className={s.email}>{user.email}</small>}
                            </>
                          )}
                        </td>
                        <td>
                          <span className={s.rolePill}>{tx(labels[user.role])}</span>
                        </td>
                        <td>
                          <Status value={user.access} />
                        </td>
                        <td>
                          <Status value={user.verification} />
                        </td>
                        <td>
                          <time dateTime={user.createdAt}>{date(user.createdAt)}</time>
                        </td>
                        <td>
                          <button
                            className={s.rowAction}
                            aria-label={tx("Manage {0}", user.displayName)}
                            onClick={() => setSelected(user.id)}
                          >
                            {tx(user.access === "DELETED" ? "History" : "Manage")}
                            <ArrowUpRight size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {person && wide && (
                  <ProfilePanel person={person} manage={() => setSelected(person.id)} />
                )}
              </div>
            ) : (
              <Empty>{tx("No users match these filters.")}</Empty>
            )}
            <Pager
              page={page}
              pageSize={query.data.pageSize}
              total={query.data.total}
              onPage={setPage}
            />
          </>
        )}
      </section>
      {selected && (
        <UserAccessDialog
          key={selected}
          id={selected}
          onClose={() => setSelected("")}
          onSaved={() => {
            window.dispatchEvent(new Event("sharebite:admin-refresh"));
            setSaved(true);
          }}
        />
      )}
    </>
  );
}

function ProfilePanel({ person, manage }: { person: ManagedUser; manage: () => void }) {
  const tx = useUiText(),
    date = useAdminDate();
  const query = useAdminQuery<ManagedUserDetail>("/api/admin/users?id=" + encodeURIComponent(person.id));
  const removed = person.access === "DELETED";
  return (
    <aside className={s.userPanel} data-testid="user-details">
      <h3>{tx("User details")}</h3>
      <span className={s.personIcon}>{removed ? "–" : person.displayName.slice(0, 1)}</span>
      <h2>{removed ? tx("Deleted account") : person.displayName}</h2>
      <p>{tx(labels[person.role])}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Status value={person.access} />
        <Status value={person.verification} />
      </div>
      <Feedback query={query} />
      {query.data && (
        <div className={s.profileStats}>
          <span>
            <strong>{query.data.activity.activeRescues}</strong>
            {tx("Active rescues")}
          </span>
          <span>
            <strong>{query.data.activity.openDonations}</strong>
            {tx("Open donations")}
          </span>
          <span>
            <strong>{query.data.activity.openRequests}</strong>
            {tx("Open food requests")}
          </span>
        </div>
      )}
      <div className={s.contact}>
        {!removed && person.email && (
          <p>
            <Mail size={16} />
            {person.email}
          </p>
        )}
        {!removed && person.phone && (
          <p>
            <Phone size={16} />
            {person.phone}
          </p>
        )}
        <p>
          <CalendarDays size={16} />
          {tx("Joined")} · {date(person.createdAt)}
        </p>
      </div>
      {query.data?.history.slice(0, 2).map((h) => (
        <div key={h.id} className="flex justify-between gap-2 items-center">
          <Status value={h.action} />
          <small>{date(h.createdAt)}</small>
        </div>
      ))}
      <button type="button" onClick={manage}>
        <ShieldCheck size={17} />
        {tx(removed ? "History" : "Manage access")}
      </button>
    </aside>
  );
}
