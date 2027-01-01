import Link from "next/link";
import { ArrowRight, ChartPie, PackageCheck, Utensils } from "lucide-react";
import {
  DashboardMetric,
  DashboardMetrics,
} from "@/components/dashboard/dashboard-ui";
import {
  PeopleGreetingIcon,
  ServingMealIcon,
} from "@/components/motion/live-icon";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { RequestStatus, STATUS_META } from "@/lib/constants/statuses";
import { ROUTES } from "@/lib/routes";
import type { NGODashboardData } from "./types";

export function Capacity({ used, limit }: { used?: number; limit: number }) {
  const bn = useLanguage().language === "bn";
  const n = (v: number) => v.toLocaleString(bn ? "bn-BD" : "en-BD");
  const known = used !== undefined && limit > 0;
  const ratio = known ? Math.round((used / limit) * 100) : 0;
  const remaining = known ? Math.max(0, limit - used) : undefined;
  return (
    <section className="panel cap" data-testid="ngo-daily-capacity">
      <div className="bar">
        <h2>{bn ? "দৈনিক খাবার সংগ্রহ" : "Daily Food Collection"}</h2>
        <ChartPie size={18} />
      </div>
      <div className="meter">
        <div
          className="ring"
          style={{
            background:
              "conic-gradient(#039472 0%,#007357 " +
              Math.min(100, ratio) +
              "%,#cdede2 0)",
          }}
        >
          <div>
            <strong>{known ? n(ratio) + "%" : "—"}</strong>
            <small>{bn ? "ব্যবহৃত" : "Used"}</small>
          </div>
        </div>
        <p className="captext">
          {remaining === undefined ? (
            bn
              ? "আজকের হিসাব পাওয়া যাচ্ছে না।"
              : "Today’s estimate is unavailable."
          ) : remaining === 0 ? (
            bn
              ? "আজকের সংগ্রহের লক্ষ্য পূরণ হয়েছে।"
              : "Today’s collection target is met."
          ) : bn ? (
            <>
              আজ আরও <strong>{n(remaining)} জনের</strong> খাবার সংগ্রহ করতে পারবেন।
            </>
          ) : (
            <>
              You can collect <strong>{n(remaining)}</strong> more{" "}
              {remaining === 1 ? "meal" : "meals"} today
            </>
          )}
        </p>
      </div>
      <div className="totals">
        <div className="bar">
          <span className="row">
            <PackageCheck size={16} />
            {bn ? "ক্লেইম" : "Claimed"}
          </span>
          <strong>{used === undefined ? "—" : n(used)}</strong>
        </div>
        <div className="bar">
          <span className="row">
            <Utensils size={16} />
            {bn ? "দৈনিক সীমা" : "Daily limit"}
          </span>
          <strong>{n(limit)}</strong>
        </div>
      </div>
    </section>
  );
}

export function Overview({ data }: { data: NGODashboardData }) {
  const bn = useLanguage().language === "bn";
  const tx = useUiText();
  const n = (v: number) => v.toLocaleString(bn ? "bn-BD" : "en-BD");
  const request =
    data.requests.find((r) =>
      [
        RequestStatus.PENDING_REVIEW,
        RequestStatus.FINDING_MATCH,
        RequestStatus.MATCHED,
      ].some((s) => s === r.status),
    ) ?? data.requests[0];
  const filled = request?.mealsFulfilled ?? 0;
  const reserved = request?.mealsReserved ?? 0;
  const target = request?.mealsNeeded ?? 0;
  return (
    <div className="bottomgrid">
      <section className="panel requests">
        <div className="bar">
          <h2>{bn ? "আমার খাবারের চাহিদা" : "My food requests"}</h2>
          <Link className="row more" href={ROUTES.ngo.requests}>
            {bn ? "সব দেখুন" : "View all"}
            <ArrowRight size={15} />
          </Link>
        </div>
        {request ? (
          <Link className="requestLink" href={ROUTES.ngo.request(request.id)}>
            <div className="bar reqname">
              <h4>{request.title}</h4>
              <span className="flag green">
                {tx(STATUS_META[request.status].label)}
              </span>
            </div>
            <div className="track">
              <div
                style={{
                  width:
                    Math.min(100, (filled / Math.max(1, target)) * 100) + "%",
                }}
              />
            </div>
            <div className="bar requestnum">
              <span>
                {bn
                  ? n(target) + " বেলার মধ্যে " + n(filled) + " বেলা বিতরণ"
                  : n(filled) + " of " + n(target) + " meals distributed"}
              </span>
              {reserved > 0 && (
                <span>
                  {n(reserved)} {bn ? "সংরক্ষিত" : "reserved"}
                </span>
              )}
              <b>
                {bn ? "বাকি " : ""}
                {n(
                  request.remainingMeals ??
                    Math.max(0, target - filled - reserved),
                )}
                {bn ? "" : " to reserve"}
              </b>
            </div>
          </Link>
        ) : (
          <Link className="row more" href={ROUTES.ngo.newRequest}>
            {tx("Create Request")} <ArrowRight size={16} />
          </Link>
        )}
      </section>
      <section className="panel impact" data-testid="ngo-stats-section">
        <div className="bar">
          <h2>{bn ? "আমাদের অবদান" : "Our impact"}</h2>
          <Link href={ROUTES.ngo.impact} className="row more">
            {bn ? "রিপোর্ট দেখুন" : "View report"}
            <ArrowRight size={15} />
          </Link>
        </div>
        <DashboardMetrics columns={2} data-testid="ngo-stats">
          <DashboardMetric
            data-stat="meals"
            label={tx("Meals distributed")}
            value={n(data.stats.mealsDistributed)}
            icon={ServingMealIcon}
          />
          <DashboardMetric
            data-stat="people"
            label={tx("People served")}
            value={n(data.stats.beneficiariesServed)}
            icon={PeopleGreetingIcon}
            tone="success"
          />
        </DashboardMetrics>
      </section>
    </div>
  );
}
