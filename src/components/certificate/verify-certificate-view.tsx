"use client";

import Link from "next/link";
import { AlertTriangle, CheckCircle2, Leaf, ShieldCheck, ShieldX, UsersRound } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { LanguageSwitch } from "@/components/ui/language-switch";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";

export interface PublicCertificateData {
  state: "verified" | "mismatch" | "not_found";
  donationId: string;
  providedCode?: string;
  expectedDigest?: string;
  title?: string;
  donorName?: string;
  ngoName?: string;
  approximateArea?: string;
  mealsDistributed?: number;
  beneficiariesServed?: number;
  estimatedCo2PreventedKg?: number;
  estimatedWaterSavedLitres?: number;
  distributedAt?: string;
}

export function VerifyCertificateView({ data }: { data: PublicCertificateData }) {
  const tx = useUiText();
  const { language } = useLanguage();
  const locale = language === "bn" ? "bn-BD" : "en-BD";

  return (
    <main className="min-h-screen bg-gradient-to-b from-emerald-50 via-white to-slate-50 px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="flex items-center justify-between gap-3">
          <Link href="/" className="text-lg font-extrabold tracking-tight text-emerald-950">
            ShareBite <span className="rounded bg-amber-300 px-1.5 py-0.5 text-xs text-slate-900">BD</span>
          </Link>
          <LanguageSwitch />
        </header>

        <Card className="overflow-hidden border-emerald-200/80 shadow-lg shadow-emerald-950/5">
          <div
            className={`px-6 py-6 text-white ${
              data.state === "verified"
                ? "bg-emerald-900"
                : data.state === "mismatch"
                  ? "bg-amber-800"
                  : "bg-slate-800"
            }`}
          >
            <div className="flex items-center gap-3">
              {data.state === "verified" ? (
                <ShieldCheck className="size-8 shrink-0 text-emerald-300" />
              ) : data.state === "mismatch" ? (
                <AlertTriangle className="size-8 shrink-0 text-amber-300" />
              ) : (
                <ShieldX className="size-8 shrink-0 text-slate-300" />
              )}
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-white/80">
                  {tx("Public CSR Certificate Verification")}
                </p>
                <h1 className="mt-0.5 text-xl font-extrabold sm:text-2xl">
                  {data.state === "verified"
                    ? tx("Verified rescue certificate")
                    : data.state === "mismatch"
                      ? tx("Verification code mismatch")
                      : tx("Certificate not found")}
                </h1>
              </div>
            </div>
          </div>

          <CardContent className="space-y-5 p-6">
            {data.state === "not_found" && (
              <p className="text-sm leading-6 text-slate-600">
                {tx("No completed distribution certificate exists for this batch ID. Only distributed rescues issue public verification records.")}
              </p>
            )}

            {data.state === "mismatch" && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                {tx("The scanned verification code does not match this certificate's cryptographic SHA-256 digest. Request the original PDF from the issuing organization.")}
              </p>
            )}

            {data.state === "verified" && (
              <>
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">
                  <CheckCircle2 className="size-4 shrink-0 text-emerald-700" />
                  <span>{tx("Authentic record verified against ShareBite BD PostgreSQL ledger.")}</span>
                </div>

                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{tx("Food donor")}</p>
                  <p className="text-xl font-extrabold text-slate-950">{data.donorName}</p>
                  <p className="text-sm text-slate-600">
                    {data.title} · {tx("Receiving charity")}: <strong className="text-slate-900">{data.ngoName}</strong>
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
                    <p className="text-[11px] font-semibold uppercase text-slate-500">{tx("Meals")}</p>
                    <p className="mt-1 text-xl font-extrabold text-emerald-800">{data.mealsDistributed}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3">
                    <p className="flex items-center gap-1 text-[11px] font-semibold uppercase text-slate-500">
                      <UsersRound className="size-3" /> {tx("People")}
                    </p>
                    <p className="mt-1 text-xl font-extrabold text-slate-900">{data.beneficiariesServed}</p>
                  </div>
                  <div className="rounded-xl border border-emerald-100 bg-white p-3">
                    <p className="flex items-center gap-1 text-[11px] font-semibold uppercase text-slate-500">
                      <Leaf className="size-3" /> CO₂e*
                    </p>
                    <p className="mt-1 text-xl font-extrabold text-emerald-800">
                      {data.estimatedCo2PreventedKg?.toFixed(1)} kg
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-100 bg-white p-3">
                    <p className="text-[11px] font-semibold uppercase text-slate-500">{tx("Water")}*</p>
                    <p className="mt-1 text-xl font-extrabold text-amber-800">
                      {data.estimatedWaterSavedLitres?.toLocaleString(locale)} L
                    </p>
                  </div>
                </div>

                <dl className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 sm:grid-cols-2">
                  <div>
                    <dt className="font-semibold text-slate-500">{tx("Batch ID")}</dt>
                    <dd className="mt-0.5 font-mono text-slate-900 break-all">{data.donationId}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-slate-500">{tx("SHA-256 Digest")}</dt>
                    <dd className="mt-0.5 font-mono font-bold text-emerald-900">{data.expectedDigest}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-slate-500">{tx("Area")}</dt>
                    <dd className="mt-0.5 text-slate-900">{data.approximateArea || "Dhaka"}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-slate-500">{tx("Distributed at")}</dt>
                    <dd className="mt-0.5 text-slate-900">
                      {data.distributedAt
                        ? new Date(data.distributedAt).toLocaleString(locale, {
                            dateStyle: "medium",
                            timeStyle: "short",
                            timeZone: "Asia/Dhaka",
                          })
                        : "—"}
                    </dd>
                  </div>
                </dl>

                <p className="text-[11px] leading-5 text-slate-500">
                  *{tx("Environmental figures are illustrative proxy estimates derived from recorded meals/weight, not certified measurements. Private contact numbers and exact street addresses are hidden for privacy.")}
                </p>
              </>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              <ButtonLink href="/" variant="outline" size="sm">
                {tx("Back to ShareBite BD")}
              </ButtonLink>
              <ButtonLink href="/login" size="sm">
                {tx("Sign in to portal")}
              </ButtonLink>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
