"use client";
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
  const router = useRouter();
  const { dispatches, activeMission, profile, dutyReady, dutyStatus, dutySaving, canGoOnDuty, acceptDispatch, syncWithUserSession, fetchDispatches } = useVolunteerStore();
  const held = activeMission?.incidentPaused || activeMission?.claimStatus === "DISPUTED";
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
    const poll = () => { if (document.visibilityState === "visible") void sync(false); };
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
    setAccepting(id); setAssignmentError("");
    try { const mission = await acceptDispatch(id); router.push(ROUTES.volunteer.mission(mission.id)); }
    catch (e) { setAssignmentError(e instanceof Error ? e.message : "Assignment failed."); setAccepting(""); }
    finally { acceptingRef.current = false; }
  }
  return <PortalShell role="volunteer" activeHref={ROUTES.volunteer.dispatches} title={tx("Available dispatches")} description={tx("NGO-claimed খাবার পৌঁছে দেওয়ার জন্য mission গ্রহণ করুন।")} profileName={profile.fullName} profileDescription={profile.role} avatarInitials={profile.avatarInitials} compactHeader headerClassName={mobile.header} actions={<RiderRefreshButton label="Refresh dispatches" disabled={loading || Boolean(accepting)} onClick={refresh} />}>
    <div className="grid gap-4">
      {(error || assignmentError) && <p role="alert" className="rounded-2xl bg-red-50 p-4 text-red-700">{tx(error || assignmentError)}</p>}
      <VolunteerDutySwitch inline />
      {activeMission && activeMission.currentStage !== "completed" && <Card><CardHeader title={tx(held ? "Under review" : "Your assigned mission")} description={activeMission.foodTitle} /><CardContent><ButtonLink href={ROUTES.volunteer.mission(activeMission.id)}>{tx(held ? "View mission details" : "Continue mission")}</ButtonLink></CardContent></Card>}
      {!loading && !error && !dispatches.length && <p className="liquid-glass-card rounded-2xl border-dashed p-8 text-center">{tx("এখন কোনো available dispatch নেই। NGO claim করলে এখানে দেখা যাবে।")}</p>}
      <div className="grid gap-5 sm:grid-cols-2">
        {dispatches.map((dispatch) => (
          <RiderDispatchCard key={dispatch.id} dispatch={dispatch} onAccept={accept} accepting={accepting === dispatch.id}
            disabled={loading || Boolean(error) || !dutyReady || dutyStatus !== "online" || dutySaving || !canGoOnDuty || Boolean(accepting) || Boolean(activeMission && activeMission.currentStage !== "completed")} />
        ))}
      </div>
    </div>
  </PortalShell>;
}
