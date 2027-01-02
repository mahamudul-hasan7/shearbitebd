"use client";
import { GlideTabs } from "@/components/motion/glide-tabs";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useDesktop } from "@/lib/hooks/use-desktop";
import { Search, Mail, Phone, CalendarDays, ShieldCheck, Users, ChevronRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { ROUTES } from "@/lib/routes";
import type { ManagedUser, ManagedUserDetail } from "@/lib/db/admin-users";
import type { AdminPage } from "@/lib/db/admin";
import { Empty, Feedback, Pager, Status, avatarInitials, avatarTone, labels, useAdminDate, useAdminQuery } from "./admin-shared";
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
  const tx = useUiText();
  const searchParams = useSearchParams();
  const urlQ = (searchParams.get("q") || "").trim().slice(0, 120);
  const [syncedQ, setSyncedQ] = useState(urlQ);
  const [search, setSearch] = useState(urlQ),
    [q, setQ] = useState(urlQ),
    [role, setRole] = useState("ALL"),
    [access, setAccess] = useState("ALL"),
    [page, setPage] = useState(1),
    [selected, setSelected] = useState("");
  if (syncedQ !== urlQ) {
    setSyncedQ(urlQ);
    setSearch(urlQ);
    setQ(urlQ);
    setPage(1);
  }
  const [saved, setSaved] = useState(false);
  const query = useAdminQuery<
    AdminPage<ManagedUser> & { roleCounts?: Record<string, number> }
  >(`/api/admin/users?${new URLSearchParams({ q, role, access, page: String(page) })}`);
  const wide = useDesktop();
  const [inspected, inspect] = useState("");
  const person = query.data?.items.find((user) => user.id === inspected) || query.data?.items[0];
  return (
    <div className={s.splitPage}>
      <section className={s.splitMain}>
        <form
          className={s.directoryToolbar}
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setQ(search.trim());
          }}
        >
          <div className={s.directorySearchRow}>
            <Input
              aria-label={tx("Search")}
              placeholder={tx("Name, organization, email, phone or ID")}
              rightElement={
                <button className={s.findButton} type="submit" aria-label={tx("Search")}>
                  <Search size={17} />
                </button>
              }
              maxLength={120}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <label className={s.statusSelectWrap}>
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
          </div>
          <div className={s.underlineTabs} role="group" aria-label={tx("Role")}>
            {["ALL", "DONOR", "NGO", "VOLUNTEER"].map((r) => {
              const count = query.data?.roleCounts?.[r];
              return (
                <button
                  type="button"
                  key={r}
                  aria-pressed={role === r}
                  onClick={() => {
                    setRole(r);
                    setPage(1);
                  }}
                >
                  <span>{tx(r === "ALL" ? "All" : labels[r])}</span>
                  {count !== undefined && <b>{count}</b>}
                </button>
              );
            })}
          </div>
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
              <div className={s.usersTableWrap}>
                <table className={`${s.table} ${s.cleanUsersTable}`}>
                  <thead>
                    <tr>
                      <th>{tx("User")}</th>
                      <th>{tx("Role")}</th>
                      <th>{tx("Account access")}</th>
                      <th>{tx("Verification")}</th>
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
                              <small className="break-all">ID · {user.id.slice(-8).toUpperCase()}</small>
                            </>
                          ) : (
                            <button
                              className={s.userRowBtn}
                              type="button"
                              aria-label={tx("View user details") + " · " + user.displayName}
                              aria-pressed={person === user}
                              onClick={() => {
                                inspect(user.id);
                                if (!wide) setSelected(user.id);
                              }}
                            >
                              <span className={s.pastelAvatar} data-tone={avatarTone(user.id)} aria-hidden="true">
                                {avatarInitials(user.displayName)}
                              </span>
                              <span className={s.userRowText}>
                                <strong>{user.displayName}</strong>
                                <small>{user.organization || `ID · ${user.id.slice(-8).toUpperCase()}`}</small>
                                {!wide && <small className={s.email}>{user.email}</small>}
                              </span>
                            </button>
                          )}
                        </td>
                        <td className={s.roleCell}>{tx(labels[user.role])}</td>
                        <td>
                          <Status value={user.access} />
                        </td>
                        <td>
                          <Status value={user.verification} />
                        </td>
                        <td>
                          <button
                            className={s.manageLink}
                            aria-label={tx("Manage {0}", user.displayName)}
                            onClick={() => setSelected(user.id)}
                          >
                            {tx(user.access === "DELETED" ? "History" : "Manage")}
                            <ChevronRight size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
      {person && wide && (
        <ProfilePanel person={person} manage={() => setSelected(person.id)} />
      )}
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
    </div>
  );
}

function ProfilePanel({ person, manage }: { person: ManagedUser; manage: () => void }) {
  const tx = useUiText(),
    date = useAdminDate();
  const query = useAdminQuery<ManagedUserDetail>("/api/admin/users?id=" + encodeURIComponent(person.id));
  const removed = person.access === "DELETED";
  return (
    <aside className={s.userDetailCard} data-testid="user-details">
      <h3>{tx("User details")}</h3>
      <span className={s.pastelAvatarLg} data-tone={avatarTone(person.id)}>
        {removed ? "–" : avatarInitials(person.displayName)}
      </span>
      <div className={s.userDetailHead}>
        <h2>{removed ? tx("Deleted account") : person.displayName}</h2>
        <p>{tx(labels[person.role])}{person.organization ? ` · ${person.organization}` : ""}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Status value={person.access} />
        <Status value={person.verification} />
      </div>
      <Feedback query={query} />
      {query.data && (
        <div className={s.statStrip}>
          <div>
            <strong>{query.data.activity.activeRescues}</strong>
            <span>{tx("Active rescues")}</span>
          </div>
          <div>
            <strong>{query.data.activity.openDonations}</strong>
            <span>{tx("Open donations")}</span>
          </div>
          <div>
            <strong>{query.data.activity.openRequests}</strong>
            <span>{tx("Open food requests")}</span>
          </div>
        </div>
      )}
      <div className={s.contactList}>
        {!removed && person.email && (
          <p>
            <Mail size={15} />
            <span>{person.email}</span>
          </p>
        )}
        {!removed && person.phone && (
          <p>
            <Phone size={15} />
            <span>{person.phone}</span>
          </p>
        )}
        <p>
          <CalendarDays size={15} />
          <span>{tx("Joined")} · {date(person.createdAt)}</span>
        </p>
      </div>
      {query.data && query.data.history.length > 0 && (
        <div className={s.detailHistory}>
          <h4>{tx("Recent activity")}</h4>
          {query.data.history.slice(0, 2).map((h) => (
            <div key={h.id} className="flex justify-between gap-2 items-center">
              <Status value={h.action} />
              <small>{date(h.createdAt)}</small>
            </div>
          ))}
        </div>
      )}
      <button type="button" className={s.manageCta} onClick={manage}>
        <ShieldCheck size={17} />
        {tx(removed ? "History" : "Manage access")}
      </button>
    </aside>
  );
}
