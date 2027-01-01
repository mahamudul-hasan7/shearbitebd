"use client";
import { SaveButton } from "@/components/motion/liquid-heart";
import { useEffect, useRef, useState } from "react";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { useLanguage } from "@/lib/i18n/language-context";
import { QrCode, Copy, Check } from "lucide-react";
import { QrMatrix } from "@/components/donation/qr-matrix";
import { Button } from "@/components/ui/button";
import {
  handoverService,
  type HandoverChallengeState,
  type HandoverKind,
} from "@/services/handover.service";
import styles from "@/components/rescue/rescue-coordination.module.css";
export function HandoverCodePanel({
  claimId,
  kind,
  selfPickup = false,
  riderArrived = false,
}: {
  claimId: string;
  kind: HandoverKind;
  selfPickup?: boolean;
  riderArrived?: boolean;
}) {
  const tx = useUiText(),
    { language } = useLanguage(),
    key = `${claimId}:${kind}`;
  const [snapshot, setSnapshot] = useState<{
    key: string;
    challenge?: HandoverChallengeState;
    error?: string;
  }>();
  const [issued, setIssued] = useState<{
    key: string;
    code: string;
    qrPayload: string;
    expiresAt: string;
    reissueAfter: string;
  }>();
  const [busy, setBusy] = useState(false),
    [now, setNow] = useState(0),
    [revision, setRevision] = useState(0),
    [copied, setCopied] = useState(false);
  const lock = useRef(false),
    readVersion = useRef(0);
  const [downloadError, setDownloadError] = useState(false);
  const qrCard = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const scrolledArrival = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    let inFlight = false;
    async function refresh() {
      if (inFlight || controller.signal.aborted) return;
      inFlight = true;
      const version = ++readVersion.current;
      try {
        const data = await handoverService.state(claimId, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted && version === readVersion.current)
          setSnapshot({
            key,
            challenge: data.challenges.find((c) => c.kind === kind),
          });
      } catch (error) {
        if (!controller.signal.aborted && version === readVersion.current)
          setSnapshot((previous) => ({
            key,
            challenge: previous?.key === key ? previous.challenge : undefined,
            error:
              error instanceof Error
                ? error.message
                : "Code status could not load.",
          }));
      } finally {
        inFlight = false;
      }
    }
    const visible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const initial = setTimeout(() => {
        setNow(Date.now());
        void refresh();
      }, 0),
      clock = setInterval(() => setNow(Date.now()), 1000),
      timer = setInterval(visible, 5000);
    window.addEventListener("focus", visible);
    return () => {
      controller.abort();
      clearTimeout(initial);
      clearInterval(clock);
      clearInterval(timer);
      window.removeEventListener("focus", visible);
    };
  }, [claimId, kind, key, revision]);
  const current = snapshot?.key === key ? snapshot : undefined,
    challenge = current?.challenge,
    code = issued?.key === key ? issued : undefined;
  const number = (value: number) =>
    value.toLocaleString(language === "bn" ? "bn-BD" : "en-BD");
  const seconds = code
    ? Math.max(0, Math.ceil((Date.parse(code.expiresAt) - now) / 1000))
    : 0;
  const cooldown = challenge?.reissueAfter
    ? Math.max(0, Math.ceil((Date.parse(challenge.reissueAfter) - now) / 1000))
    : 0;
  const consumed = !!challenge?.consumedAt,
    matching = !!code && code.reissueAfter === challenge?.reissueAfter;
  const visible =
    matching &&
    !current?.error &&
    challenge?.canIssue &&
    !consumed &&
    challenge.attemptsRemaining > 0 &&
    seconds > 0;
  useEffect(() => {
    if (!visible) return;
    const frame = requestAnimationFrame(() => qrCard.current?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" }));
    return () => cancelAnimationFrame(frame);
  }, [visible]);
  useEffect(() => {
    if (!riderArrived || consumed || visible || scrolledArrival.current) return;
    scrolledArrival.current = true;
    const frame = requestAnimationFrame(() =>
      panelRef.current?.scrollIntoView({
        block: "center",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      }),
    );
    return () => cancelAnimationFrame(frame);
  }, [riderArrived, consumed, visible]);
  async function generate() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setIssued(undefined);
    setDownloadError(false);
    ++readVersion.current;
    try {
      const result = await handoverService.issue(claimId, kind);
      setIssued({ key, ...result });
      setNow(Date.now());
      setRevision((value) => value + 1);
    } catch (error) {
      setSnapshot((previous) => ({
        key,
        challenge: previous?.key === key ? previous.challenge : undefined,
        error:
          error instanceof Error ? error.message : "Code could not be created.",
      }));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <section
      ref={panelRef}
      className={styles.panel}
      id="handover"
      data-testid="handover-owner"
      data-rider-arrived={riderArrived || undefined}
    >
      <div className={styles.panelHeader}>
        <div>
          <h2>
            {tx(
              kind === "PICKUP"
                ? "Pickup handover code"
                : "Delivery handover code",
            )}
          </h2>
        </div>
      </div>
      <div className={styles.panelBody}>
        {!current && <p role="status">{tx("Checking handover status…")}</p>}
        {current?.error && (
          <div role="alert">
            <p>{tx(current.error)}</p>
            <Button
              variant="outline"
              onClick={() => setRevision((value) => value + 1)}
            >
              {tx("Refresh code status")}
            </Button>
          </div>
        )}
        {consumed ? (
          <p className="font-semibold text-brand-800">
            {tx("Handover verified ✓")}
          </p>
        ) : (
          <>
            {visible && (
              <div ref={qrCard} className="@container grid justify-items-center gap-4 rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-4 text-center @[460px]:grid-cols-[auto_minmax(0,1fr)] @[460px]:items-center @[460px]:justify-items-start @[460px]:p-5 @[460px]:text-left">
                <p className="w-full text-sm font-semibold leading-relaxed @[460px]:col-span-2">
                  {tx(kind === "PICKUP"
                    ? selfPickup ? "Show this code only to the collecting NGO at pickup." : "Show the rider this QR or code as you hand over the food."
                    : "Show the rider this QR or code once you have received the food.")}
                </p>
                <div className="shrink-0">
                  <QrMatrix
                    value={code!.qrPayload}
                    size={184}
                    label={tx("Handover QR code")}
                  />
                </div>
                <div className="flex w-full min-w-0 flex-col items-center gap-2.5 @[460px]:items-start">
                  <div className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold leading-snug text-emerald-800">
                    <QrCode className="size-3.5 shrink-0" />
                    <span>{tx("QR + 6-Digit Handover Proof")}</span>
                  </div>
                  <SaveButton type="button" variant="outline" size="sm" className="whitespace-nowrap" onClick={async () => {
                    try {
                      const { toDataURL } = await import("qrcode");
                      const link = document.createElement("a");
                      link.href = await toDataURL(code!.qrPayload, { width: 480, margin: 4, errorCorrectionLevel: "M" });
                      link.download = `sharebite-${kind.toLowerCase()}-qr.png`;
                      link.click();
                      setDownloadError(false);
                    } catch { setDownloadError(true); }
                  }}>{tx("Save QR image")}</SaveButton>
                  {downloadError && <p role="alert">{tx("QR image could not be saved. Try again or use the six-digit code.")}</p>}
                  <div className="flex flex-wrap items-center justify-center gap-2.5 @[460px]:justify-start">
                    <p
                      aria-label={tx("Six digit handover code")}
                      className="select-all whitespace-nowrap font-mono text-3xl font-extrabold tracking-[0.16em] text-ink-900 tabular-nums @[460px]:text-4xl"
                    >
                      {code!.code}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(code!.code);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }}
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                    >
                      {copied ? <Check className="size-3.5 shrink-0" /> : <Copy className="size-3.5 shrink-0" />}
                      <span>{copied ? tx("Copied") : tx("Copy")}</span>
                    </button>
                  </div>
                  <p className="whitespace-nowrap text-sm font-medium text-muted-600" role="timer" aria-live="off">
                    {tx(
                      "Code valid for {0}:{1}",
                      number(Math.floor(seconds / 60)),
                      (seconds % 60).toLocaleString(
                        language === "bn" ? "bn-BD" : "en-BD",
                        { minimumIntegerDigits: 2, useGrouping: false },
                      ),
                    )}
                  </p>
                </div>
              </div>
            )}
            {code && !visible && !current?.error && (
              <p>
                {tx(
                  matching && seconds === 0
                    ? "Code expired. Generate a replacement."
                    : "The code is not currently usable. Refresh its status or generate a replacement when available.",
                )}
              </p>
            )}
            {challenge && !challenge.canIssue && (
              <p>
                {challenge.opensAt
                  ? tx("Pickup opens at {0}. You can create the code then.", new Date(challenge.opensAt).toLocaleString(language === "bn" ? "bn-BD" : "en-BD", { dateStyle: "medium", timeStyle: "short" }))
                  : tx("This handover is not ready. Check the rescue stage and collection deadline.")}
              </p>
            )}
            {challenge?.issuedAt && !code && (
              <p>
                {tx(
                  "Code শুধু তৈরির সময় দেখানো হয়। প্রয়োজন হলে replacement তৈরি করুন।",
                )}
              </p>
            )}
            {challenge?.canIssue && !current?.error && !visible && (
              riderArrived ? (
                <div role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-900">
                  {tx(kind === "PICKUP"
                    ? "The rider has arrived. Generate your pickup QR or code now."
                    : "The rider has arrived at your NGO. Generate your delivery QR or code now.")}
                </div>
              ) : (
                <p className="text-sm font-semibold">
                  {tx(kind === "PICKUP"
                    ? selfPickup ? "Create the code when the NGO arrives to collect the food." : "Create the code when the rider arrives to collect the food."
                    : "Create the code when the rider arrives with the food.")}
                </p>
              )
            )}
            {challenge && (
              <Button
                variant={visible ? "outline" : "primary"}
                disabled={
                  busy ||
                  !!current?.error ||
                  !challenge.canIssue ||
                  cooldown > 0
                }
                onClick={() => void generate()}
              >
                {tx(
                  busy
                    ? "Creating…"
                    : challenge.issuedAt
                      ? "Generate replacement code"
                      : "Generate six-digit code",
                )}
              </Button>
            )}
            {cooldown > 0 && (
              <p className={styles.status}>
                {tx("Replacement available in {0} seconds", number(cooldown))}
              </p>
            )}
            {challenge?.issuedAt && (
              <p className={styles.status}>
                {tx(
                  "{0} verification attempts remain",
                  number(challenge.attemptsRemaining),
                )}
              </p>
            )}
            <p className={styles.status}>
              {tx(
                "Codes are single use and valid for up to 10 minutes, within the donor's handover deadline.",
              )}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
