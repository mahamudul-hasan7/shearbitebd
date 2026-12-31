"use client";
import { useLanguage } from "@/lib/i18n/language-context";
import { useDesktop } from "@/lib/hooks/use-desktop";
import { LocationMap } from "@/components/maps/location-map";
import type { AvailableDispatch } from "./volunteer-types";
import { RiderDispatchCard } from "./rider-dispatch-card";
import { VolunteerDutySwitch } from "./volunteer-duty-switch";
import { RiderRefreshButton } from "./rider-refresh-button";
import mobile from "./rider-mobile.module.css";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PortalShell } from "@/components/layout/portal-shell";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useVolunteerStore } from "@/features/volunteer-dashboard/volunteer-store";
import { ROUTES } from "@/lib/routes";

export function VolunteerDispatchesView() {
  const tx = useUiText();
  const { language } = useLanguage();
  const router = useRouter();
  const {
    dispatches,
    activeMission,
    profile,
    dutyReady,
    dutyStatus,
    dutySaving,
    canGoOnDuty,
    acceptDispatch,
    syncWithUserSession,
    fetchDispatches,
  } = useVolunteerStore();
  const held = activeMission?.incidentPaused || activeMission?.claimStatus === "DISPUTED";
  const desktop = useDesktop();
  const [preview, setPreview] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const selected = dispatches.find((job) => job.id === preview) || dispatches[0];
  const [error, setError] = useState("");
  const [assignmentError, setAssignmentError] = useState("");
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState("");
  const acceptingRef = useRef(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (accepting) return;
    const controller = new AbortController();
    const { signal } = controller;
    let pending = false;
    async function sync(initial: boolean) {
      if (signal.aborted || pending || acceptingRef.current) return;
      pending = true;
      try {
        if (initial) await syncWithUserSession(undefined, undefined, signal);
        else await fetchDispatches(signal);
        if (!signal.aborted) setError("");
      } catch (e) {
        if (!signal.aborted) setError(e instanceof Error ? e.message : "Dispatches could not load.");
      } finally {
        pending = false;
        if (!signal.aborted) setLoading(false);
      }
    }
    void sync(true);
    const poll = () => {
      if (document.visibilityState === "visible") void sync(false);
    };
    const timer = window.setInterval(poll, 10000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [accepting, revision, syncWithUserSession, fetchDispatches]);
  function refresh() {
    setAssignmentError("");
    setLoading(true);
    setRevision((current) => current + 1);
  }
  async function accept(id: string) {
    if (acceptingRef.current || loading || error) return;
    acceptingRef.current = true;
    setAccepting(id);
    setAssignmentError("");
    try {
      const mission = await acceptDispatch(id);
      router.push(ROUTES.volunteer.mission(mission.id));
    } catch (e) {
      setAssignmentError(e instanceof Error ? e.message : "Assignment failed.");
      setAccepting("");
    } finally {
      acceptingRef.current = false;
    }
  }
  return (
    <PortalShell
      role="volunteer"
      activeHref={ROUTES.volunteer.dispatches}
      title={tx("Available dispatches")}
      description={tx("NGO-claimed খাবার পৌঁছে দেওয়ার জন্য mission গ্রহণ করুন।")}
      profileName={profile.fullName}
      profileDescription={profile.role}
      avatarInitials={profile.avatarInitials}
      compactHeader
      headerClassName={mobile.header}
      actions={
        <RiderRefreshButton
          label="Refresh dispatches"
          disabled={loading || Boolean(accepting)}
          onClick={refresh}
        />
      }
    >
      <div className="grid gap-4">
        {(error || assignmentError) && (
          <p role="alert" className="rounded-2xl bg-red-50 p-4 text-red-700">
            {tx(error || assignmentError)}
          </p>
        )}
        <VolunteerDutySwitch inline />
        {activeMission && activeMission.currentStage !== "completed" && (
          <Card>
            <CardHeader
              title={tx(held ? "Under review" : "Your assigned mission")}
              description={activeMission.foodTitle + " · " + (language === "bn" ? "নতুন কাজ নেওয়ার আগে চলমান কাজ শেষ করুন।" : "Finish this mission before accepting another.")}
            />
            <CardContent>
              <ButtonLink href={ROUTES.volunteer.mission(activeMission.id)}>
                {tx(held ? "View mission details" : "Continue mission")}
              </ButtonLink>
            </CardContent>
          </Card>
        )}
        {!loading && !error && !dispatches.length && (
          <p className="liquid-glass-card rounded-2xl border-dashed p-8 text-center">
            {tx("এখন কোনো available dispatch নেই। NGO claim করলে এখানে দেখা যাবে।")}
          </p>
        )}
        {selected && (
          <section
            data-testid="delivery-board"
            className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,.95fr)_minmax(0,1.05fr)]"
          >
            <div className="grid min-w-0 gap-3">
              <h2 className="text-lg font-bold">
                {tx("Nearby jobs")} · {dispatches.length}
              </h2>
              {dispatches.map((dispatch) => (
                <RiderDispatchCard
                  key={dispatch.id}
                  dispatch={dispatch}
                  onAccept={accept}
                  accepting={accepting === dispatch.id}
                  selected={selected.id === dispatch.id && (desktop || !collapsed)}
                  onPreview={() => {
                    setCollapsed(!desktop && selected.id === dispatch.id && !collapsed);
                    setPreview(dispatch.id);
                  }}
                  route={
                    !desktop && !collapsed && selected.id === dispatch.id ? (
                      <DispatchPreview job={selected} />
                    ) : undefined
                  }
                  disabled={
                    loading ||
                    Boolean(error) ||
                    !dutyReady ||
                    dutyStatus !== "online" ||
                    dutySaving ||
                    !canGoOnDuty ||
                    Boolean(accepting) ||
                    Boolean(activeMission && activeMission.currentStage !== "completed")
                  }
                />
              ))}
            </div>
            {desktop && (
              <div className="liquid-glass-card sticky top-24 hidden min-w-0 gap-3 rounded-3xl p-4 lg:grid">
                <h2 className="font-heading text-lg font-bold">{selected.foodType}</h2>
                <DispatchPreview job={selected} />
                <div className="flex flex-wrap gap-3 text-sm font-semibold">
                  <span>
                    {tx("Pickup:")} {selected.donorArea}
                  </span>{" "}
                  →{" "}
                  <span>
                    {tx("Deliver to:")} {selected.ngoArea}
                  </span>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </PortalShell>
  );
}

function DispatchPreview({ job }: { job: AvailableDispatch }) {
  const tx = useUiText();
  const from = job.pickupAreaPin,
    to = job.deliveryAreaPin;
  return (
    <div className="grid min-w-0 gap-2">
      {from && to && (
        <LocationMap expandable
          className="max-md:h-[clamp(275px,34svh,350px)] h-[clamp(200px,28svh,330px)] lg:h-[clamp(310px,50vh,530px)]"
          points={[
            {
              id: "pickup",
              label: job.donorArea,
              coordinates: from,
              approximate: true,
              approximateHint: tx("Approximate areas only"),
            },
            {
              id: "delivery",
              label: job.ngoArea,
              coordinates: to,
              approximate: true,
              approximateHint: tx("Approximate areas only"),
            },
          ]}
          routePath={[from, to]}
          label={tx("Delivery route preview")}
        />
      )}
      <p className="text-xs text-muted-600">{tx("Approximate areas only")}</p>
    </div>
  );
}
