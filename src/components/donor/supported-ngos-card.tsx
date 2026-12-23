"use client";

import { useLanguage } from "@/lib/i18n/language-context";
import { UiText } from "@/lib/i18n/ui-text-node";
import { getUiLocale } from "@/lib/i18n/locale";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { ArrowRight, Building2, MapPin, Utensils } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ROUTES } from "@/lib/routes";
import type { SupportedNGOSummary } from "@/features/donor-dashboard/types";

export function SupportedNgosCard({ ngos }: { ngos: SupportedNGOSummary[] }) {
  const tx = useUiText();
  const { language } = useLanguage();
  const isBn = language === "bn";
  const locale = getUiLocale();
  return (
    <Card className="h-full border-white/80">
      <CardHeader
        title={tx("সহায়তাপ্রাপ্ত পার্টনার এনজিও")}
        description={tx("যেসব সার্টিফাইড এনজিও আপনার খাদ্য সরাসরি অভাবী মানুষের মাঝে পৌঁছে দিয়েছে।")}
        action={
          <Link
            href={ROUTES.donor.ngos}
            className="inline-flex min-h-11 items-center px-1 text-xs font-bold text-emerald-700 hover:text-emerald-800 font-heading hover:underline"
          ><UiText source={"সবগুলো দেখুন →"} /></Link>
        }
      />
      <CardContent className="grid gap-3">
        {ngos.map((ngo) => (
          <Link
            key={ngo.id}
            href={ROUTES.donor.ngoProfile(ngo.id)}
            className="liquid-glass-tile group min-w-0 overflow-hidden rounded-2xl p-3.5 sm:p-4 transition-all hover:-translate-y-0.5 hover:border-emerald-400/60"
          >
            <div className="flex min-w-0 items-start gap-3">
              <span className="grid size-10 sm:size-12 shrink-0 place-items-center rounded-xl sm:rounded-2xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 text-emerald-800 ring-1 ring-emerald-300/50 shadow-2xs">
                <Building2 className="size-5 sm:size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <h3 className="min-w-0 font-black leading-snug text-ink-900 font-heading">{ngo.name}</h3>
                  <ArrowRight className="size-4 shrink-0 text-emerald-600 transition-transform group-hover:translate-x-1" />
                </div>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-600">
                  <MapPin className="size-3.5 text-emerald-600" /> {ngo.serviceAreas.slice(0, 2).join(" · ")}
                </p>
                <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold font-heading">
                  <span className="rounded-full bg-emerald-100/85 px-2.5 py-1 text-emerald-900 border border-emerald-300/45">
                    <Utensils className="mr-1 inline size-3.5 text-emerald-700" />
                    {ngo.mealsSupported.toLocaleString(locale)}{isBn ? "" : " "}{tx("টি মিল যৌথভাবে বিতরণ")}</span>
                  <span className="rounded-full bg-white/85 px-2.5 py-1 text-slate-700 ring-1 ring-white shadow-2xs">
                    {ngo.completedRescues.toLocaleString(locale)}{isBn ? "" : " "}{tx("টি সফল উদ্ধার")}</span>
                </div>
              </div>
            </div>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}
