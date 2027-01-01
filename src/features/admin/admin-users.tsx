"use client";
import { GlideTabs } from "@/components/motion/glide-tabs";
import Link from "next/link";
import { useState } from "react";
import { Search, ShieldCheck, Users, ArrowUpRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { ROUTES } from "@/lib/routes";
import type { ManagedUser } from "@/lib/db/admin-users";
import type { AdminPage } from "@/lib/db/admin";
import {
  Empty,
  Feedback,
  Pager,
  Status,
  labels,
  useAdminDate,
  useAdminQuery,
} from "./admin-shared";
import { UserAccessDialog } from "./user-access-dialog";
import s from "./admin.module.css";

export function UserControlLinks({
  current,
}: {
  current: "verifications" | "users";
}) {
  const tx = useUiText();
  return (
    <GlideTabs as="nav" tone="access" className={s.userTabs} aria-label={tx("User control")}>
      <Link
        href={ROUTES.admin.verifications}
        aria-current={current === "verifications" ? "page" : undefined}
      >
        <ShieldCheck size={19} />
        <span>
          {tx("Verification Requests")}
          <small>{tx("Review new account documents")}</small>
        </span>
      </Link>
      <Link
        href={ROUTES.admin.users}
        aria-current={current === "users" ? "page" : undefined}
      >
        <Users size={19} />
        <span>
          {tx("All Users")}
          <small>{tx("Manage account access")}</small>
        </span>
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
  const [inspected,inspect]=useState("");
  const person=query.data?.items.find(user=>user.id===inspected) || query.data?.items[0];
  return (
    <>
      <UserControlLinks current="users" />
      <p className={s.userIntro}>
        {tx(
          "Search every donor, NGO and volunteer. Verification and account access are managed separately.",
        )}
      </p>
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
            placeholder={tx("Name, organization, email, phone or ID")}
            leftIcon={<Search size={17} />}
            maxLength={120}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <label className={s.field}>
            {tx("Account access")}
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
          <label className={s.field}>
            {tx("Role")}
            <select
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">{tx("All roles")}</option>
              {["DONOR", "NGO", "VOLUNTEER"].map((r) => (
                <option key={r} value={r}>
                  {tx(labels[r])}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit">{tx("Search")}</Button>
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
                  <tr key={user.id} data-current={user===person}>
                      <td>
                        {user.access === "DELETED" ? (
                          <>
                            <strong>{tx("Deleted account")}</strong>
                            <small className="break-all">ID · {user.id}</small>
                          </>
                        ) : (
                          <>
                          <button className={s.personName} type="button" aria-label={tx("View user details")+" · "+user.displayName} aria-pressed={person===user}
                            onClick={()=>{inspect(user.id);if(!window.matchMedia("(min-width: 1200px)").matches)setSelected(user.id)}}>
                            <span aria-hidden="true">{user.displayName.slice(0,1)}</span>{user.displayName}
                          </button>
                            <small>{user.organization}</small>
                            <small>{user.email}</small>
                          </>
                        )}
                      </td>
                      <td>
                        <span className={s.rolePill}>
                          {tx(labels[user.role])}
                        </span>
                      </td>
                      <td>
                        <Status value={user.access} />
                      </td>
                      <td>
                        <Status value={user.verification} />
                      </td>
                      <td>
                        <time dateTime={user.createdAt}>
                          {date(user.createdAt)}
                        </time>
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
              {person && <aside className={s.userPanel} data-testid="user-details">
                <p>{tx("User details")}</p>
                <span className={s.personIcon}>{person.access==="DELETED"?"–":person.displayName.slice(0,1)}</span>
                <h2>{person.access==="DELETED"?tx("Deleted account"):person.displayName}</h2>
                <p>{tx(labels[person.role])}</p>
                <Status value={person.access}/>
                <p>{tx("Joined")} · {date(person.createdAt)}</p>
                <p>{tx("Verification")}</p>
                <Status value={person.verification}/>
                <button type="button" onClick={()=>setSelected(person.id)}>{tx(person.access==="DELETED"?"History":"Manage access")} →</button>
              </aside>}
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
            query.refresh();
            setSaved(true);
          }}
        />
      )}
    </>
  );
}
