"use client";
import { UiText } from "@/lib/i18n/ui-text-node";
import { pickupDeadline } from "@/lib/pickup-deadline";
import { getUiLocale } from "@/lib/i18n/locale";
import { useUiText } from "@/lib/i18n/use-ui-text";

import Image from "next/image";
import { sampleDonationImage } from "@/lib/sample-donation-images";
import { CalendarClock, Edit3, MapPin, Utensils, Zap } from "lucide-react";
import { RescueClock } from "@/components/donor/rescue-clock";
import { Alert } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import type {
  DonationDraft,
  DonationDraftErrors,
  DonationDraftField,
  DonationWizardStep,
} from "@/features/donations/types";
import { FOOD_CATEGORY_LABELS, STORAGE_CONDITION_LABELS } from "@/lib/constants/domain";
import { calculateUrgencyScore } from "@/lib/selectors/donation-selectors";

const checklistBn: Array<{ field: DonationDraftField; label: string; description: string }> = [
  {
    field: "freshlyPrepared",
    label: "রান্নার সময় ও সতেজতার সত্যতা",
    description: "The preparation time and food condition I entered are accurate.",
  },
  {
    field: "properlyCovered",
    label: "ফুড-গ্রেড বক্সে সঠিকভাবে সিলযুক্ত",
    description: "The food is covered in food-safe packaging to protect it from contamination.",
  },
  {
    field: "noVisibleSpoilage",
    label: "নষ্ট বা পচনের কোনো লক্ষণ নেই",
    description: "I have checked that the food has no unusual smell, mould or visible spoilage.",
  },
  {
    field: "storedSafely",
    label: "নির্ধারিত তাপমাত্রায় সংরক্ষণ",
    description: "I stored the food according to the storage condition I selected.",
  },
  {
    field: "allergensCompleted",
    label: "অ্যালার্জেন ও খাদ্য উপাদান তথ্য",
    description:
      "I have listed the ingredients that could cause allergies, or stated that none are known.",
  },
  {
    field: "realisticDeadline",
    label: "বাস্তবসম্মত পিকআপ সময়সীমা",
    description: "The pickup window and safe food deadline allow enough time to collect the food.",
  },
  {
    field: "accuracyConfirmed",
    label: "দাতা প্রতিষ্ঠানের সত্যতা ঘোষণা",
    description: "I confirm that the information I provided is accurate.",
  },
];

function readableDateBn(value: string) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp)
    ? new Intl.DateTimeFormat(getUiLocale(), {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "numeric",
        hour12: true,
      }).format(timestamp)
    : "নির্ধারিত নয়";
}

export function SafetyReviewStep({
  draft,
  errors,
  update,
  editStep,
}: {
  draft: DonationDraft;
  errors: DonationDraftErrors;
  update: (field: DonationDraftField, value: string | boolean | string[]) => void;
  editStep: (step: DonationWizardStep) => void;
}) {
  const tx = useUiText();
  const confirmed = checklistBn.filter((item) => draft[item.field] === true).length;
  const hasChecklistErrors = checklistBn.some((item) => errors[item.field]);
  const urgencyScore = calculateUrgencyScore({
    safePickupDeadline: draft.safePickupDeadline,
    priority: draft.priority,
  });
  const photo = draft.photoUrls[0] || sampleDonationImage(draft.sampleImageId)?.url;
  const rows = [
    {
      step: 1,
      icon: Utensils,
      title: "Food details",
      value: [
        draft.title,
        draft.quantity + " " + tx(draft.quantityUnit),
        tx(FOOD_CATEGORY_LABELS[draft.category]),
        draft.allergenInfo,
      ]
        .filter(Boolean)
        .join(" · "),
    },
    {
      step: 2,
      icon: CalendarClock,
      title: "Time and storage",
      value: [
        tx(STORAGE_CONDITION_LABELS[draft.storageCondition]),
        tx(draft.foodCondition),
        readableDateBn(draft.preparationTime) + " – " + readableDateBn(draft.safePickupDeadline),
      ].join(" · "),
    },
    {
      step: 4,
      icon: MapPin,
      title: "Pickup details",
      value: [
        draft.pickupAddress,
        draft.contactPerson,
        readableDateBn(draft.pickupWindowStart) + " – " + readableDateBn(draft.pickupWindowEnd),
      ].join(" · "),
    },
  ] as const;
  return (
    <div className="grid gap-6">
      <div
        data-testid="post-review"
        className="grid min-w-0 items-start gap-4 lg:grid-cols-[1.12fr_1fr]"
      >
        <section className="order-2 grid min-w-0 divide-y divide-emerald-900/10 rounded-2xl border border-line bg-white/80 px-3 lg:order-1 sm:px-5">
          {rows.map(({ step, icon: Icon, title, value }) => (
            <div key={step} className="flex items-center gap-3 py-3 sm:py-5">
              <Icon className="size-5 shrink-0 text-emerald-700" />
              <div className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
                <h3 className="font-bold">{tx(title)}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">{value}</p>
              </div>
              <button
                type="button"
                aria-label={
                  step === 2 ? tx("Edit time and storage") : tx("পরিবর্তন করুন") + " · " + tx(title)
                }
                onClick={() => editStep(step)}
                className="grid size-11 shrink-0 place-items-center rounded-xl text-emerald-800 hover:bg-emerald-50"
              >
                <Edit3 size={18} />
              </button>
            </div>
          ))}
        </section>
        <aside className="order-1 min-w-0 rounded-2xl border border-line bg-white p-3 lg:order-2">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="font-heading text-base font-bold">{tx("Post preview")}</h3>
            <button
              type="button"
              onClick={() => editStep(3)}
              className="min-h-11 px-1 text-sm font-bold text-emerald-800"
            >
              {tx("Edit photos")}
            </button>
          </div>
          {photo ? (
            <div className="relative h-32 overflow-hidden rounded-xl sm:h-56">
              <Image
                fill
                unoptimized
                src={photo}
                sizes="(max-width:1023px) 96vw, 40vw"
                alt={draft.title}
                className="object-cover"
              />
              {!draft.photoUrls.length && (
                <span className="absolute bottom-2 left-2 rounded-lg bg-black/70 px-2 py-1 text-xs text-white">
                  {tx("Sample photo")}
                </span>
              )}
            </div>
          ) : (
            <p className="rounded-xl bg-emerald-50 p-4 text-sm">{tx("Photo not provided")}</p>
          )}
          <h3 className="mt-3 font-heading text-lg font-bold [overflow-wrap:anywhere]">{draft.title}</h3>
          <p className="text-sm text-slate-600">
            {draft.quantity} {tx(draft.quantityUnit)} · {draft.approximateArea}
          </p>
          <p className="mt-1 text-sm font-semibold text-amber-800">
            {tx(
              "Pickup by {0}",
              readableDateBn(pickupDeadline(draft.safePickupDeadline, draft.pickupWindowEnd)),
            )}
          </p>
        </aside>
      </div>
      <Alert
        tone="warning"
        title={tx("খাদ্য নিরাপত্তা অঙ্গীকার (BFSA নির্দেশিকা)")}
        description={tx(
          "ShareBite BD খাদ্য সুরক্ষা নীতি অনুযায়ী প্রতিটি খাবারকে অবশ্যই ভোজ্য ও স্বাস্থ্যসম্মত হতে হবে। মিথ্যা বা বিভ্রান্তিকর তথ্যের কারণে খাদ্য নিরাপত্তা ঝুঁকির সৃষ্টি হলে অ্যাকাউন্ট বাতিল হতে পারে।",
        )}
      />

      <div>
        <h3 className="text-lg font-black text-slate-900 font-heading">
          {tx("খাদ্য নিরাপত্তা চেকলিস্ট (বাধ্যতামূলক)")}
        </h3>
        <p className="mt-1 text-xs text-slate-600 font-normal">
          {tx("অনুদান তালিকাটি চূড়ান্তভাবে প্রকাশের পূর্বে প্রতিটি ঘোষণায় সম্মতি প্রদান করুন।")}
        </p>
        <div className="mt-3 flex items-center gap-3" role="status" data-testid="safety-progress">
          <div
            className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100"
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full bg-emerald-600 transition-all"
              style={{ width: `${(confirmed / checklistBn.length) * 100}%` }}
            />
          </div>
          <span className="shrink-0 text-xs font-bold text-emerald-800">
            {tx("{0} of {1} declarations confirmed", confirmed, checklistBn.length)}
          </span>
        </div>

        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {checklistBn.map((item) => (
            <Checkbox
              key={item.field}
              name={item.field}
              checked={Boolean(draft[item.field])}
              onChange={(event) => update(item.field, event.target.checked)}
              error={errors[item.field]}
              label={tx(item.label)}
              description={tx(item.description)}
              containerClassName={
                errors[item.field]
                  ? "[&_label]:border-rose-300 [&_label]:bg-rose-50"
                  : draft[item.field]
                    ? "[&_label]:border-emerald-200 [&_label]:bg-emerald-50/50"
                    : undefined
              }
            />
          ))}
        </div>
      </div>

      {/* Urgency Score Card */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-3xl border border-amber-500/20 bg-amber-50/60 p-5">
        <div>
          <div className="flex items-center gap-2">
            <Zap className="size-4 text-amber-600" />
            <h4 className="font-black text-sm text-slate-900 font-heading">
              {tx("আনুমানিক রেসকিউ জরুরি মাত্রা:")}
              {urgencyScore}
              <UiText source={"/১০০"} />
            </h4>
          </div>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed max-w-lg">
            {tx(
              "নিরাপদ পিকআপের সময়সীমার ওপর ভিত্তি করে এই স্কোর স্বয়ংক্রিয়ভাবে নির্ধারিত হয়, যা নিকটবর্তী ভলান্টিয়ারদের দ্রুত রেসপন্স করতে সহায়তা করে।",
            )}
          </p>
        </div>
        <RescueClock deadline={draft.safePickupDeadline} compact />
      </div>

      {hasChecklistErrors && (
        <Alert
          tone="danger"
          title={tx("অসম্পূর্ণ চেকলিস্ট")}
          description={tx("অনুগ্রহ করে উপরের সবগুলো চেকলিস্টের ঘরে টিক চিহ্ন দিয়ে সম্মতি প্রদান করুন।")}
        />
      )}
    </div>
  );
}
