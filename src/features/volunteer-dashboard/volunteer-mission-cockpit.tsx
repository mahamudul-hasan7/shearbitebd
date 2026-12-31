"use client";
import { PickupUrgency } from "@/components/donation/pickup-urgency";
import { MissionMapSheet } from "./mission-map-sheet";
import { MissionChat } from "@/components/mission-chat/mission-chat";
import { HandoverQrScanner } from "@/components/donation/handover-qr-scanner";
import { canScanHandoverQr, handoverQrCameraTypes, handoverQrImageTypes, readHandoverQrImage } from "@/components/donation/handover-qr-image";
import { DemoBadge } from "@/components/ui/demo-badge";
import { isLiveRiderFix } from "@/lib/rider-location";
import { useClock } from "@/lib/hooks/use-clock";
import { ReleaseMissionButton } from "./release-mission-button";
import { missionDeadline } from "@/lib/pickup-deadline";
import { RiderRefreshButton } from "./rider-refresh-button";
import mobile from "./rider-mobile.module.css";
import { RescueMapDisclosure } from "@/components/rescue/rescue-map-disclosure";
import { RescueJourneyLayout } from "@/components/rescue/rescue-journey-layout";
import { useCallback, useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Camera, ChevronDown, Clock3, ImageUp, LocateFixed, MapPin, Navigation, Phone, QrCode, Radio } from "lucide-react";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { useLanguage } from "@/lib/i18n/language-context";
import { useMockAuth } from "@/features/auth/mock-auth";
import { RescueLocationMap } from "@/components/maps/rescue-location-map";
import { RescueProgress } from "@/components/progress/rescue-progress";
import { RescueNextAction } from "@/components/rescue/rescue-next-action";
import { RescueContactCard } from "@/components/rescue/rescue-contact-card";
import { rescueNextStep } from "@/lib/rescue-next-step";
import { addressText, navigationUrl } from "@/lib/locations";
import { WorkspaceSkeleton } from "@/components/ui/skeleton";
import { PortalShell } from "@/components/layout/portal-shell";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useVolunteerStore } from "./volunteer-store";
import type { MissionStage } from "./volunteer-types";
import { IncidentPanel } from "@/features/incidents/incident-panel";
import { isMissionChatClosed } from "@/lib/constants/statuses";
import { ROUTES } from "@/lib/routes";
import styles from "@/components/rescue/rescue-coordination.module.css";
import { RIDER_STAGE_ACTIONS } from "./rider-stage-actions";
export function VolunteerMissionCockpit({ missionId }: { missionId: string }) {
  const tx = useUiText(),
    { language } = useLanguage(),
    { session } = useMockAuth(),
    router = useRouter();
  const {
    activeMission,
    syncWithUserSession,
    loadMission,
    advanceStage,
    updateLiveLocation,
    stopLiveLocation,
    verifyOtp,
    verifyQr,
    releaseMission,
  } = useVolunteerStore();
  const owner = session?.role === "VOLUNTEER" ? session.id : undefined;
  const mission =
    owner &&
    activeMission?.volunteerProfileId === session?.volunteerProfileId &&
    (activeMission?.id === missionId || activeMission?.claimId === missionId)
      ? activeMission
      : null;
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [stale, setStale] = useState(false),
    [pinValue, setPinValue] = useState<{ key: string; value: string }>(),
    [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState<{ success: boolean; message: string }>();
  const [qrScannerKey, setQrScannerKey] = useState<string>();
  const [qrValue, setQrValue] = useState<{ key: string; payload: string }>();
  const [qrImage, setQrImage] = useState<{ key: string; reading: boolean; error?: string }>();
  const [gpsClaim, setGpsClaim] = useState<string>();
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsError, setGpsError] = useState<string>();
  const gpsWrites = useRef<Promise<void>>(Promise.resolve());
  const qrImageInput = useRef<HTMLInputElement>(null);
  const qrCameraInput = useRef<HTMLInputElement>(null);
  const qrImageRead = useRef<AbortController | null>(null);
  const otpId = useId();
  const confirmId = useId();
  const lock = useRef(false);
  const task = useRef<HTMLDivElement>(null);
  function focusNextStep() {
    window.requestAnimationFrame(() => {
      // The sheet scrolls its own content when the stage changes.
      if (task.current?.closest("dialog")) return;
      task.current?.scrollIntoView({
        block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    });
  }

  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    let inFlight = false;
    async function poll(initial = false) {
      if (inFlight || controller.signal.aborted) return;
      inFlight = true;
      try {
        if (initial)
          await syncWithUserSession(undefined, undefined, controller.signal);
        await loadMission(missionId, controller.signal);
        if (!controller.signal.aborted) setStale(false);
      } catch {
        if (!controller.signal.aborted) setStale(true);
      } finally {
        inFlight = false;
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    const refresh = () => {
      if (document.visibilityState === "visible") void poll();
    };
    void poll(true);
    const timer = setInterval(refresh, 5000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [owner, missionId, revision, syncWithUserSession, loadMission]);
  const now = useClock();
  const deadline = mission ? missionDeadline(mission) : undefined;
  const expired = now !== null && !!deadline && Date.parse(deadline) <= now;
  const model = rescueNextStep({
    role: "volunteer",
    status: mission?.claimStatus || "ASSIGNED",
    routeStage: mission?.currentStage,
    expired,
  });
  const pinKey = `${owner}:${missionId}:${model.action}`;
  const pin = pinValue?.key === pinKey ? pinValue.value : "";
  const setPin = (value: string) => { setPinValue({ key: pinKey, value }); setQrValue(undefined); };
  const qrProof = qrValue?.key === pinKey ? qrValue.payload : undefined;
  const currentQrImage = qrImage?.key === pinKey ? qrImage : undefined;
  const readingQrImage = currentQrImage?.reading ?? false;
  const cameraAvailable = canScanHandoverQr();
  const handoverKind = model.action === "PICKUP_CODE" ? "PICKUP" : model.action === "DELIVERY_CODE" ? "DELIVERY" : undefined;
  const acceptQr = useCallback((payload: string) => {
    setQrValue({ key: pinKey, payload });
    setPinValue(undefined);
    setQrImage(undefined);
    setNotice(undefined);
    setQrScannerKey(undefined);
  }, [pinKey]);
  useEffect(() => {
    if (!qrProof || busy || stale) return;
    const frame = window.requestAnimationFrame(() => document.getElementById(confirmId)?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [busy, confirmId, qrProof, stale]);
  const closeScanner = useCallback(() => setQrScannerKey(undefined), []);
  const useOtp = useCallback(() => {
    setQrValue(undefined);
    setQrImage(undefined);
    setQrScannerKey(undefined);
    window.requestAnimationFrame(() => document.getElementById(otpId)?.focus());
  }, [otpId]);
  useEffect(() => () => {
    qrImageRead.current?.abort();
    qrImageRead.current = null;
  }, [pinKey]);
  const stageAction = Object.keys(RIDER_STAGE_ACTIONS).includes(model.action || "")
    ? (model.action as MissionStage)
    : undefined;
  const codeAction = handoverKind !== undefined;
  const active =
    !!mission &&
    !mission.incidentPaused &&
    !expired &&
    !["CANCELLED", "EXPIRED", "DISPUTED", "DELIVERED", "DISTRIBUTED"].includes(
      mission.claimStatus || "",
    );
  const liveClaimId = active ? mission?.claimId : undefined;
  const gpsSharing = Boolean(liveClaimId && gpsClaim === liveClaimId);
  const gpsUnavailable =
    typeof window === "undefined" ? undefined :
    !window.isSecureContext ? "GPS requires HTTPS or localhost. You can still view the route and use Directions." :
    !navigator.geolocation ? "Location access is unavailable on this browser." : undefined;
  const gpsLive = gpsSharing && isLiveRiderFix(mission?.riderLocationSharing, mission?.riderLocationAt, now);
  useEffect(() => {
    if (!gpsSharing || !liveClaimId) return;
    let active = true;
    let sending = false;
    let lastPush = 0;
    let sessionId: string | undefined;
    const onError = (error: unknown) => {
      if (!active) return;
      setGpsError(error instanceof Error ? error.message : "Could not update live location.");
      setGpsClaim(undefined);
    };
    const watch = navigator.geolocation.watchPosition(position => {
      if (!active || sending || Date.now() - lastPush < 4000) return;
      lastPush = Date.now();
      sending = true;
      const coords = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      gpsWrites.current = gpsWrites.current.then(async () => {
        if (!active) return;
        const result = await updateLiveLocation(coords, liveClaimId, { sessionId });
        sessionId = result.sessionId ?? undefined;
        if (active) setGpsError(undefined);
      }).catch(onError).finally(() => { sending = false; });
    }, error => {
      if (!active) return;
      if (error.code === error.PERMISSION_DENIED) {
        onError(new Error("Location access was blocked. Check both device location services and the site permission, then try again."));
      } else {
        setGpsError(error.code === error.TIMEOUT
          ? "GPS timed out. Waiting for a new location…"
          : "Waiting for GPS signal...");
      }
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });

    const stop = () => {
      if (!active) return;
      active = false;
      navigator.geolocation.clearWatch(watch);
      // A first fix may still be saving. End its session before any subsequent start.
      gpsWrites.current = gpsWrites.current.then(async () => {
        if (sessionId) await stopLiveLocation(liveClaimId, sessionId);
      }).catch(() => setGpsError("GPS stop could not be confirmed. The last pin will expire."));
    };
    const leave = () => { stop(); setGpsClaim(undefined); };
    window.addEventListener("pagehide", leave);
    return () => { window.removeEventListener("pagehide", leave); stop(); };
  }, [gpsSharing, liveClaimId, updateLiveLocation, stopLiveLocation]);

  async function sendCurrentPinOnce() {
    if (!liveClaimId || gpsUnavailable) return;
    setGpsBusy(true);
    setGpsError(undefined);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await updateLiveLocation(
            { latitude: pos.coords.latitude, longitude: pos.coords.longitude },
            liveClaimId,
          );
        } catch (err) {
          setGpsError(err instanceof Error ? err.message : "Could not update live location.");
        } finally {
          setGpsBusy(false);
        }
      },
      (err) => {
        setGpsBusy(false);
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? "Location access was blocked. Check both device location services and the site permission, then try again."
            : err.code === err.TIMEOUT
              ? "GPS timed out. Try again."
              : "Could not read GPS location. Try again outdoors or near a window.",
        );
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }
  const delivering = mission?.claimStatus === "PICKED_UP";
  const target = delivering ? mission?.dropoffCoordinates : mission?.pickupCoordinates;
  const street = delivering ? mission?.ngoAddress : mission?.donorAddress;
  const handoverPhone = delivering ? mission?.ngoPhone : mission?.donorPhone;
  const callLabel = tx(delivering ? "Call the receiving NGO" : "Call the donor");
  const locale = language === "bn" ? "bn-BD" : "en-BD";
  const pickupLabel = addressText(mission?.donorAddress, mission?.donorArea);
  const deliveryLabel = addressText(mission?.ngoAddress, mission?.ngoArea);
  const destination = delivering ? deliveryLabel : pickupLabel;
  // A saved street can be searched, but only a saved pin is a route destination.
  const routeHref = target ? navigationUrl(target, delivering ? mission?.pickupCoordinates : undefined)
    : street ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destination)}` : undefined;
  const routeLabel = tx(target ? (delivering ? "Navigate to NGO" : "Navigate to pickup") : "Find address on map");
  const releaseControl = active && mission?.claimStatus === "ASSIGNED" && (
    <ReleaseMissionButton key={mission.id} title={mission.foodTitle} disabled={busy || stale || readingQrImage}
      onConfirm={releaseAssignedMission} />
  );
  async function chooseQrImage(event: ChangeEvent<HTMLInputElement>, allowCameraCapture = false) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || !mission?.claimId || !handoverKind || !active || busy || lock.current || stale || qrImageRead.current) return;

    const controller = new AbortController();
    qrImageRead.current = controller;
    setQrImage({ key: pinKey, reading: true });
    setQrValue(undefined);
    setNotice(undefined);
    const result = await readHandoverQrImage(file, mission.claimId, handoverKind, { allowCameraCapture });
    if (controller.signal.aborted) return;
    qrImageRead.current = null;
    if ("error" in result) setQrImage({ key: pinKey, reading: false, error: result.error });
    else acceptQr(result.payload);
  }
  async function progress(stage: MissionStage) {
    if (lock.current || stale || !active) return;
    lock.current = true;
    setBusy(true);
    setNotice(undefined);
    try {
      await advanceStage(stage);
      focusNextStep();
    } catch (error) {
      setStale(true);
      setNotice({
        success: false,
        message:
          error instanceof Error ? error.message : "Stage update failed.",
      });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function releaseAssignedMission() {
    if (lock.current || stale || !active || !mission || mission.claimStatus !== "ASSIGNED") return;
    lock.current = true;
    setBusy(true);
    setNotice(undefined);
    try {
      await releaseMission(mission.id);
      router.push(ROUTES.volunteer.dispatches);
    } catch (error) {
      setNotice({
        success: false,
        message: error instanceof Error ? error.message : "Could not release mission.",
      });
      lock.current = false;
      setBusy(false);
    }
  }
  async function verify(event: FormEvent) {
    event.preventDefault();
    if (lock.current || stale || !active || !codeAction || readingQrImage || qrImageRead.current) return;
    lock.current = true;
    setBusy(true);
    setNotice(undefined);
    try {
      const result = await (qrProof ? verifyQr(qrProof) : verifyOtp(pin));
      setNotice(result);
      if (result.success) { setPin(""); focusNextStep(); }
    } catch (error) {
      setStale(true);
      setNotice({
        success: false,
        message:
          error instanceof Error ? error.message : "Verification failed.",
      });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const layout = active && stageAction ? "trip" : "handover";
  // Freeze the disclosure key while a handover advances inside the dialog.
  const [mapLayout, setMapLayout] = useState<typeof layout | null>(null);
  const inMap = !!(mapLayout && (mission?.pickupCoordinates || mission?.dropoffCoordinates || mission?.riderCoordinates));
  // Completing or releasing a mission can unmount the map before its dialog fires close.
  if (mapLayout && !inMap) setMapLayout(null);

  // Keep the rider's phone screen awake while viewing the fullscreen map or sharing live GPS.
  useEffect(() => {
    if (!active || (!gpsSharing && !inMap)) return;
    if (typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let released = false;
    let sentinel: WakeLockSentinel | undefined;
    const acquire = async () => {
      if (released || document.visibilityState !== "visible") return;
      try {
        sentinel = await navigator.wakeLock.request("screen");
        sentinel.addEventListener("release", () => {
          sentinel = undefined;
        });
      } catch {
        // Ignore when unsupported or denied by browser power policy.
      }
    };
    void acquire();
    const onVisibility = () => {
      if (document.visibilityState === "visible" && !sentinel) void acquire();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      released = true;
      document.removeEventListener("visibilitychange", onVisibility);
      void sentinel?.release().catch(() => {});
    };
  }, [active, gpsSharing, inMap]);
  const retryNotice = stale && (
    <div role="alert" data-error="true" className={styles.notice}>
      <p>
        {tx(
          "Mission updates could not load. Refresh to reconnect before continuing.",
        )}
      </p>
      <Button
        variant="outline"
        onClick={() => setRevision((value) => value + 1)}
      >
        {tx("Try again")}
      </Button>
    </div>
  );
  const actions = mission && (
    <div ref={task} className={mobile.task} data-testid="rider-current-task">
      {active && stageAction ? (
        <section data-testid="rescue-next-action" className={`liquid-glass-card ${mobile.stop}`}>
          <div className={mobile.destination}>
            <span className={mobile.stopLabel}>
              <MapPin size={16} aria-hidden="true" />{tx(delivering ? "Delivery stop" : "Pickup stop")}
            </span>
            <h2>{delivering ? mission.ngoName : mission.donorName}</h2>
            <p>{destination}</p>
            {!delivering && deadline && <PickupUrgency cutoff={Date.parse(deadline)} />}
            {deadline && (
              <div className={mobile.deadline}>
                <Clock3 size={15} aria-hidden="true" />
                {tx(delivering ? "Safety deadline" : "Pick up by")}
                <time dateTime={deadline}>
                  {new Date(deadline).toLocaleString(locale, { timeZone: "Asia/Dhaka", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                </time>
              </div>
            )}
          </div>
          <a href="#mission-gps" className="hidden min-h-10 items-center gap-2 rounded-xl bg-emerald-50 px-3 text-sm font-semibold text-emerald-900 lg:flex">
            <Radio size={16} aria-hidden="true" />
            {gpsUnavailable ? (language === "bn" ? "জিপিএস পাওয়া যাচ্ছে না" : "GPS unavailable")
              : gpsSharing ? tx(gpsLive ? "Live rider GPS active" : "Waiting for GPS signal...")
              : (language === "bn" ? "জিপিএস শেয়ার বন্ধ" : "GPS sharing off")} →
          </a>
          <div className={mobile.stopActions}>
            {(routeHref || handoverPhone) && (
              <div className={mobile.stopTools}>
                {handoverPhone && (
                  <a href={`tel:${handoverPhone}`} aria-label={callLabel}>
                    <Phone size={16} aria-hidden="true" />{tx("Call")}
                  </a>
                )}
                {routeHref && (
                  <a href={routeHref} aria-label={routeLabel} target="_blank" rel="noopener noreferrer">
                    <Navigation size={16} aria-hidden="true" />{tx(target ? "Directions" : "Find on map")}
                  </a>
                )}
              </div>
            )}
            <Button fullWidth disabled={busy || stale} onClick={() => void progress(stageAction)}>
              {tx(RIDER_STAGE_ACTIONS[stageAction])}
            </Button>
          </div>
          <ButtonLink variant="outline" href={ROUTES.volunteer.reportIssue(mission.id)}>{tx("Report an issue")}</ButtonLink>
          {releaseControl}
        </section>
      ) : !codeAction || !active ? (
        <RescueNextAction model={model} stale={stale}>
          {model.action === "REPORT_ISSUE" && (
            <ButtonLink
              href={ROUTES.volunteer.reportIssue(mission.id)}
              variant="danger"
            >
              {tx("Report an issue / history")}
            </ButtonLink>
          )}
          {["DELIVERED", "DISTRIBUTED"].includes(
            mission.claimStatus || "",
          ) && (
            <ButtonLink href={ROUTES.volunteer.history} variant="outline">
              {tx("View mission history")}
            </ButtonLink>
          )}
        </RescueNextAction>
      ) : null}
      {notice && (
        <p
          role={notice.success ? "status" : "alert"}
          className={styles.notice}
          data-error={!notice.success}
        >
          {tx(notice.message)}
        </p>
      )}
      {active && codeAction && (
        <section
          className={styles.panel}
          id="mission-action"
          data-testid="mission-handover"
        >
          <div className={`${styles.panelHeader} ${mobile.codeHeader}`}>
            <div>
              <p className="line-clamp-1 text-xs font-semibold" title={mission.foodTitle}>{mission.foodTitle}<DemoBadge show={mission.isDemo} /></p>
              <h2>
                {tx(
                  model.action === "PICKUP_CODE"
                    ? "Verify food pickup"
                    : "Verify food delivery",
                )}
              </h2>
            </div>
            {(routeHref || handoverPhone) && (
              <div className={mobile.handoverTools}>
                {routeHref && (
                  <a href={routeHref} aria-label={routeLabel} title={routeLabel} target="_blank" rel="noopener noreferrer">
                    <Navigation size={18} aria-hidden="true" />
                  </a>
                )}
                {handoverPhone && (
                  <a href={`tel:${handoverPhone}`} aria-label={callLabel} title={callLabel}>
                    <Phone size={18} aria-hidden="true" />
                  </a>
                )}
              </div>
            )}
            <p className="col-span-full">
              {tx(delivering ? "After handing over the food, scan the NGO’s QR or enter its code."
                : "When you receive the food, scan the donor’s QR or enter their code.")}
            </p>
            {delivering && <div className={mobile.deliveryAddress}>
              <strong>{mission.ngoName}</strong> · {destination}
            </div>}
          </div>
          <div className={styles.panelBody}>
            <form className={styles.codeForm} data-testid="handover-inputs" onSubmit={verify}>
              <div className={styles.scanner}>
                <QrCode size={62} strokeWidth={1.4} aria-hidden="true"/>
                <strong>{tx(delivering ? "Scan delivery QR":"Scan donor QR")}</strong>
              <div role="group" aria-label={tx("Handover QR options")} className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-auto min-h-11 min-w-0 px-2.5 py-2 text-center leading-snug"
                  disabled={busy || stale || readingQrImage}
                  leftIcon={<QrCode className="size-4" aria-hidden="true" />}
                  onClick={() => { setQrImage(undefined); setQrScannerKey(pinKey); }}
                >
                  {tx(cameraAvailable ? "Scan handover QR" : "More QR options")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-auto min-h-11 min-w-0 px-2.5 py-2 text-center leading-snug"
                  disabled={busy || stale || readingQrImage}
                  leftIcon={<ImageUp className="size-4" aria-hidden="true" />}
                  onClick={() => qrImageInput.current?.click()}
                >
                  {tx("Choose QR image")}
                </Button>
                <input
                  ref={qrImageInput}
                  type="file"
                  hidden
                  tabIndex={-1}
                  accept={handoverQrImageTypes}
                  data-testid="mission-qr-image"
                  onChange={event => void chooseQrImage(event)}
                />
                {!cameraAvailable && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      className="col-span-2 h-auto min-h-11 border-emerald-300/90 bg-emerald-50/75 px-3 py-2 text-center font-bold leading-snug text-emerald-900 hover:bg-emerald-100/80"
                      disabled={busy || stale || readingQrImage}
                      leftIcon={<Camera className="size-4" aria-hidden="true" />}
                      data-testid="mission-qr-camera-btn"
                      onClick={() => qrCameraInput.current?.click()}
                    >
                      {tx("Open phone camera")}
                    </Button>
                    <input
                      ref={qrCameraInput}
                      type="file"
                      hidden
                      tabIndex={-1}
                      accept={handoverQrCameraTypes}
                      capture="environment"
                      data-testid="mission-qr-camera"
                      onChange={event => void chooseQrImage(event, true)}
                    />
                  </>
                )}
              </div>
              {!cameraAvailable && !qrProof && <p className={styles.status}>{tx("On this connection, choose a QR image or enter the six-digit code.")}</p>}
              {readingQrImage && <p role="status" className={styles.status}>{tx("Reading QR image…")}</p>}
              {currentQrImage?.error && <p role="alert" className="text-sm text-danger">{tx(currentQrImage.error)}</p>}
              </div>
              <div className={styles.manualCode}>
              {qrProof ? <div className="grid gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3" data-testid="scanned-handover-qr">
                <p className="font-semibold">{tx("QR ready to verify")}</p>
                <p className="text-sm">{tx("Confirm only after handing over the food. Scanning alone does not complete the handover.")}</p>
              </div> : <Input
                id={otpId}
                label={tx("Six-digit handover code")}
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={pin}
                disabled={busy || stale || readingQrImage}
                onChange={(event) =>
                  setPin(event.target.value.replace(/[০-৯]/g, digit => String(digit.charCodeAt(0) - 0x09e6)).replace(/\D/g, ""))
                }
              />}
              <div className="flex flex-wrap gap-2.5">
                <Button
                  fullWidth
                  id={confirmId}
                  type="submit"
                  disabled={busy || stale || readingQrImage || (!qrProof && pin.length !== 6)}
                >
                  {tx(
                    busy
                      ? "Verifying…"
                      : model.action === "PICKUP_CODE"
                        ? "Confirm pickup"
                        : "Confirm delivery",
                  )}
                </Button>
                {qrProof && <Button type="button" variant="outline" disabled={busy || stale} onClick={useOtp}>{tx("Use six-digit code instead")}</Button>}
              </div>
              <p className={styles.status}>
                {tx(
                  "A code is single use. For an expired or locked code, ask its owner for a replacement.",
                )}
              </p>
              </div>
            </form>
            {releaseControl}
          </div>
        </section>
      )}
    </div>
  );
  const checkpoints = mission && (
    <>
      <div className={`${styles.rescueIdentity} ${mobile.missionSummary}`}>
        <div className={styles.summaryInfo}>
          <span className={styles.reference}>
            {tx("Claim reference")} · {mission.claimId}
          </span>
          <h2>{mission.foodTitle}<DemoBadge show={mission.isDemo} /></h2>
          <p>
            {mission.donorName} → {mission.ngoName}
          </p>
        </div>
        {mission.claimId && session && (
          <MissionChat
            key={`${session.id}:${mission.claimId}`}
            userId={session.id}
            claimId={mission.claimId}
            title={mission.foodTitle}
            closed={isMissionChatClosed(mission.claimStatus)}
          />
        )}
      </div>
      <RescueProgress
        journey
        collapsibleSteps
        status={mission.claimStatus || "ASSIGNED"}
        routeStage={mission.currentStage}
        publishedAt={mission.publishedAt}
        reservedAt={mission.reservedAt}
        assignedAt={mission.assignedAt}
        pickedUpAt={mission.pickedUpAt}
        deliveredAt={mission.deliveredAt}
        distributedAt={mission.distributedAt}
        updatedAt={mission.updatedAt}
        cancellationReason={mission.cancellationReason}
        stale={stale}
      />
    </>
  );
  const missionDetails = mission && (
    <>
      <div className={styles.grid}>
        <div className={styles.column}>
          <div className={styles.contacts}>
            <RescueContactCard
              title="Pickup from donor"
              name={mission.donorName}
              address={pickupLabel}
              contact={mission.donorContact}
              phone={mission.donorPhone}
            />
            <RescueContactCard
              title="Deliver to NGO"
              name={mission.ngoName}
              address={deliveryLabel}
              contact={mission.ngoContact}
              phone={mission.ngoPhone}
            />
          </div>
        </div>
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2>{tx("Rescue essentials")}</h2>
          </div>
          <div className={styles.panelBody}>
            <dl className={styles.facts}>
              <div>
                <dt>{tx("Estimated meals")}</dt>
                <dd>{mission.servings.toLocaleString(locale)}</dd>
              </div>
              <div>
                <dt>{tx("Storage condition")}</dt>
                <dd>
                  {tx(
                    mission.storageCondition
                      .toLowerCase()
                      .replaceAll("_", " "),
                  )}
                </dd>
              </div>
              <div>
                <dt>{tx("Donor-declared safe deadline:")}</dt>
                <dd>
                  {new Date(mission.safeDeadline).toLocaleString(locale, { timeZone: "Asia/Dhaka" })}
                </dd>
              </div>
            </dl>
            <ButtonLink
              href={ROUTES.volunteer.reportIssue(mission.id)}
              variant="outline"
            >
              {tx("Report an issue / history")}
            </ButtonLink>
          </div>
        </section>
      </div>
      {mission.claimId && (
        <details className={styles.disclosure}>
          <summary>
            {tx("Issues & rescue history")}
            <ChevronDown size={17} />
          </summary>
          <div>
            <IncidentPanel claimId={mission.claimId} />
          </div>
        </details>
      )}
    </>
  );
  return (
    <PortalShell
      role="volunteer"
      activeHref={ROUTES.volunteer.mission(mission?.id || missionId)}
      title={tx("Rescue mission")}
      description={tx(
        "One clear next step, with server-verified pickup and delivery handovers.",
      )}
      profileName={session?.displayName || "Volunteer"}
      notificationHref={ROUTES.volunteer.notifications}
      backHref={ROUTES.volunteer.dispatches}
      backClassName={styles.rescueBack}
      backLabel={tx("Return to dispatches")}
      compactHeader
      headerClassName={styles.rescueHeader}
      actions={<RiderRefreshButton onClick={() => setRevision(value => value + 1)} disabled={loading} />}
    >
      <div className={styles.workspace}>
        {loading && !mission && (
          <WorkspaceSkeleton label={tx("Loading assigned mission…")} />
        )}
        {!inMap && retryNotice}
        {!loading && !mission && !stale && (
          <div className={styles.notice}>
            <p>{tx("No assigned mission is available for this account.")}</p>
            <ButtonLink href={ROUTES.volunteer.dispatches}>
              {tx("Return to dispatches")}
            </ButtonLink>
          </div>
        )}
        {mission && (
          <>
            <RescueJourneyLayout
              view={layout}
              action={!inMap && actions}
              progress={!inMap && checkpoints}
              map={
                <RescueMapDisclosure
                  key={mapLayout ?? layout}
                  featured={!!(active && stageAction)}
                  pickupLabel={pickupLabel}
                  deliveryLabel={deliveryLabel}
                >
                  <RescueLocationMap
                    focused
                    panel={{
                      open: inMap,
                      onOpenChange: open => setMapLayout(open ? layout : null),
                      content: details => (
                        <MissionMapSheet
                          title={mission.foodTitle}
                          stage={model.action}
                          status={tx(codeAction ? (delivering ? "Verify food delivery" : "Verify food pickup")
                            : stageAction && active ? (delivering ? "Delivery stop" : "Pickup stop") : "Rescue mission")}
                        >
                          {retryNotice}
                          {active && !gpsUnavailable && (
                            <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs">
                              <span className="flex min-w-0 items-center gap-1.5 font-semibold text-emerald-950">
                                <Radio className={`size-4 shrink-0 ${gpsSharing ? "text-emerald-600" : "text-slate-500"}`} />
                                <span className="truncate">
                                  {gpsSharing
                                    ? tx(gpsLive ? "Live rider GPS active" : "Waiting for GPS signal...")
                                    : tx("Location sharing")}
                                </span>
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant={gpsSharing ? "primary" : "outline"}
                                disabled={gpsBusy}
                                onClick={() => {
                                  setGpsError(undefined);
                                  setGpsClaim(gpsSharing ? undefined : liveClaimId);
                                }}
                                data-testid="sheet-toggle-live-gps"
                              >
                                {gpsSharing ? tx("Stop live GPS") : tx("Start live GPS")}
                              </Button>
                            </div>
                          )}
                          {actions}
                          {details}
                          {checkpoints}
                          {missionDetails}
                        </MissionMapSheet>
                      ),
                    }}
                    pickup={mission.pickupCoordinates}
                    delivery={mission.dropoffCoordinates}
                    pickupLabel={pickupLabel}
                    deliveryLabel={deliveryLabel}
                    liveRiderCoordinates={mission.riderCoordinates}
                    riderLocationAt={mission.riderLocationAt}
                    riderLocationSharing={mission.riderLocationSharing}
                    riderName={session?.displayName}
                    routeStage={mission.currentStage}
                    deadlineIso={
                      mission.currentStage === "cargo_loaded" ||
                      mission.currentStage === "en_route_dropoff" ||
                      mission.currentStage === "at_dropoff"
                        ? mission.safeDeadline
                        : mission.pickupWindowEnd || mission.safeDeadline
                    }
                  >
                    {active && (
                      <details className="min-w-0">
                        <summary id="mission-gps" className="scroll-mt-24 min-h-11 cursor-pointer py-3 text-[13px] font-bold text-emerald-800 lg:text-sm">
                          {tx("Location sharing")}
                          {gpsSharing && (
                            <span> · {tx(gpsLive ? "Live rider GPS active" : "Waiting for GPS signal...")}</span>
                          )}
                        </summary>
                        {gpsUnavailable ? (
                          <div
                            role="status"
                            data-testid="gps-unavailable"
                            className="grid gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-5 text-amber-950"
                          >
                            <p>{tx(gpsUnavailable)}</p>
                            {routeHref && (
                              <a
                                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white font-semibold text-emerald-900"
                                href={routeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <Navigation size={16} aria-hidden="true" />
                                {tx("Directions")}
                              </a>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-white/90 px-3.5 py-2.5 text-xs">
                            <div className="flex items-center gap-2 font-semibold text-ink-900">
                              <Radio className={`size-4 ${gpsSharing ? "text-emerald-600" : "text-slate-500"}`} />
                              <span>
                                {gpsSharing
                                  ? tx(
                                      gpsLive ? "Sharing live GPS with donor & NGO" : "Waiting for GPS signal...",
                                    )
                                  : tx("Share your live GPS while heading to pickup or delivery")}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant={gpsSharing ? "primary" : "outline"}
                                disabled={gpsBusy}
                                onClick={() => {
                                  setGpsError(undefined);
                                  setGpsClaim(gpsSharing ? undefined : liveClaimId);
                                }}
                                data-testid="toggle-live-gps"
                              >
                                {gpsSharing ? tx("Stop live GPS") : tx("Start live GPS")}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={gpsBusy || gpsSharing}
                                leftIcon={<LocateFixed className="size-3.5" />}
                                onClick={() => void sendCurrentPinOnce()}
                                data-testid="send-gps-pin"
                              >
                                {gpsBusy ? tx("Reading GPS...") : tx("Update GPS pin")}
                              </Button>
                            </div>
                          </div>
                        )}
                        {gpsError && (
                          <p
                            role="alert"
                            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800"
                          >
                            {tx(gpsError)}
                          </p>
                        )}
                      </details>
                    )}
                  </RescueLocationMap>
                </RescueMapDisclosure>
              }
            />
            {!inMap && missionDetails}
          </>
        )}
      </div>
      {qrScannerKey === pinKey && active && handoverKind && mission?.claimId && (
        <HandoverQrScanner key={pinKey} claimId={mission.claimId} kind={handoverKind} onScan={acceptQr} onUseOtp={useOtp} onClose={closeScanner} />
      )}
    </PortalShell>
  );
}
