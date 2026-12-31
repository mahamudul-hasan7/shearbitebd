"use client";
import { useState } from "react";
import { isLiveRiderFix } from "@/lib/rider-location";
import { useClock } from "@/lib/hooks/use-clock";
import { Button } from "@/components/ui/button";
import { HandoverQrScanner } from "@/components/donation/handover-qr-scanner";
import { useLanguage } from "@/lib/i18n/language-context";
import { apiRequest } from "@/services/http";
import { handoverService } from "@/services/handover.service";
import type { Claim } from "@/types/domain";

export function SelfPickupPanel({
  claim,
  stale,
  refresh,
  initiallyOpen = false,
}: {
  claim: Claim;
  stale: boolean;
  refresh: () => void;
  initiallyOpen?: boolean;
}) {
  const bn = useLanguage().language === "bn";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [code, setCode] = useState("");
  const [scan, setScan] = useState(false);
  const start = claim.status === "RESERVED";
  const arrive = claim.status === "PICKED_UP";
  async function submit(qr?: string) {
    if (busy || stale) return;
    setBusy(true);
    setScan(false);
    setError("");
    try {
      if (start || arrive)
        await apiRequest("/api/claims", {
          method: "PATCH",
          body: JSON.stringify({
            id: claim.id,
            action: start ? "selfPickup" : "confirmArrival",
          }),
        });
      else if (qr) await handoverService.verifyQr(claim.id, "PICKUP", qr);
      else await handoverService.verify(claim.id, "PICKUP", code);
      setCode("");
      refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : bn
            ? "আবার চেষ্টা করুন"
            : "Please try again",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section data-testid="pickup-options" className="grid gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-br from-white to-emerald-50 p-5 text-sm text-emerald-950">
      <h3 className="font-bold">
        {bn ? "নিজস্ব ব্যবস্থায় সংগ্রহ" : "NGO self-pickup"}
      </h3>
      {start ? (
        <details open={initiallyOpen}>

          <summary className="cursor-pointer rounded-xl bg-emerald-700 px-4 py-3 text-center font-bold text-white">
            {bn ? "রাইডার পাচ্ছেন না?" : "No rider available?"}
          </summary>
          <p className="my-3 leading-relaxed">
            {bn
              ? "নিজে সংগ্রহের দায়িত্ব নিলে রাইডার খোঁজা বন্ধ হবে। ডোনারের কাছ থেকে কোড বা QR নিয়ে খাবার যাচাই করুন।"
              : "This stops the rider search. Collect the food yourself and verify the donor’s code or QR at pickup."}
          </p>
          <Button disabled={busy || stale} onClick={() => submit()}>
            {bn ? "নিজে সংগ্রহ করব" : "I will collect this food"}
          </Button>
        </details>
      ) : arrive ? (
        <>
          <p>
            {bn
              ? "খাবার গন্তব্যে পৌঁছানোর পর নিশ্চিত করুন। এরপর রিসিপ্ট দিন।"
              : "Confirm once the food reaches your NGO. Record a receipt next."}
          </p>
          <Button disabled={busy || stale} onClick={() => submit()}>
            {bn ? "খাবার এনজিওতে পৌঁছেছে" : "Food arrived at our NGO"}
          </Button>
        </>
      ) : (
        <>
          <label className="grid gap-2">
            {bn ? "ডোনারের ছয় অঙ্কের কোড" : "Donor’s six-digit code"}
            <input
              className="min-w-0 rounded-xl border bg-white p-3 text-base tracking-widest"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
          </label>
          <Button
            disabled={busy || stale || code.length !== 6}
            onClick={() => submit()}
          >
            {bn ? "পিকআপ যাচাই করুন" : "Verify pickup"}
          </Button>
          <Button
            variant="outline"
            disabled={busy || stale}
            onClick={() => setScan(true)}
          >
            {bn ? "QR স্ক্যান" : "Scan donor QR"}
          </Button>
          {scan && (
            <HandoverQrScanner
              claimId={claim.id}
              kind="PICKUP"
              onScan={submit}
              onClose={() => setScan(false)}
              onUseOtp={() => setScan(false)}
            />
          )}
        </>
      )}
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
    </section>
  );
}

export function PickupEstimate({ claim }: { claim?: Claim }) {
  const bn = useLanguage().language === "bn";
  const now = useClock();
  if (
    !claim ||
    claim.status !== "ASSIGNED" ||
    !claim.estimatedPickupAt ||
    !isLiveRiderFix(claim.riderLocationSharing, claim.riderLocationAt, now)
  )
    return null;
  return (
    <p className="py-1 text-sm font-semibold text-emerald-800">
      {bn ? "আনুমানিক পিকআপ" : "Estimated pickup"} ·{" "}
      {new Date(claim.estimatedPickupAt).toLocaleTimeString(
        bn ? "bn-BD" : "en-BD",
        { timeZone: "Asia/Dhaka", hour: "numeric", minute: "2-digit" },
      )}
      <small className="block font-normal">
        {bn
          ? "জিপিএস দূরত্ব অনুযায়ী, যানজট বাদে"
          : "Based on GPS distance, excludes traffic"}
      </small>
    </p>
  );
}
