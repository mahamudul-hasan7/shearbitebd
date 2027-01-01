"use client";

import { HoldConfirm } from "@/components/motion/hold-confirm";
import { Ban, Send } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ExecutiveDialog } from "@/components/ui/executive-dialog";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { toServiceError } from "@/services";

export const CANCELLATION_REASONS_BN = [
  { value: "খাবারটি ইতোমধ্যে স্থানীয়ভাবে বিতরণ করা হয়েছে", label: "খাবারটি ইতোমধ্যে স্থানীয়ভাবে বিতরণ করা হয়েছে" },
  { value: "নিরাপদ পিকআপের নির্ধারিত সময় আর রক্ষা করা সম্ভব নয়", label: "নিরাপদ পিকআপের নির্ধারিত সময় আর রক্ষা করা সম্ভব নয়" },
  { value: "পোস্টকৃত তথ্যে গুরুতর ভুল রয়েছে (নতুন করে পোস্ট করা হবে)", label: "পোস্টকৃত তথ্যে গুরুতর ভুল রয়েছে (নতুন করে পোস্ট করা হবে)" },
  { value: "পিকআপ লোকেশনে অনাকাঙ্ক্ষিত জরুরি পরিস্থিতি বা বিদ্যুৎ বিভ্রাট", label: "পিকআপ লোকেশনে অনাকাঙ্ক্ষিত জরুরি পরিস্থিতি বা বিদ্যুৎ বিভ্রাট" },
  { value: "খাবারের গুণমান সন্তোষজনক না থাকায় বাতিল করা হয়েছে", label: "খাবারের গুণমান সন্তোষজনক না থাকায় বাতিল করা হয়েছে" },
  { value: "অন্যান্য কারণ", label: "অন্যান্য কারণ" },
] as const;

function CancelDonationDialogInner({
  donationTitle,
  onClose,
  onConfirm,
}: {
  donationTitle?: string;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const tx = useUiText();
  const formId = useId();
  const [busy, setBusy] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelDetails, setCancelDetails] = useState("");
  const [error, setError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function close() {
    if (!busy) onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    setFieldErrors({});
    if (!cancelReason) {
      setFieldErrors({ cancellationReason: "অনুদান বাতিলের একটি কারণ নির্বাচন করুন।" });
      return;
    }
    try {
      setBusy(true);
      await onConfirm(`${cancelReason}${cancelDetails.trim() ? `: ${cancelDetails.trim()}` : ""}`);
      onClose();
    } catch (caught: unknown) {
      const serviceError = toServiceError(caught);
      setError(serviceError.message);
      setFieldErrors(serviceError.fieldErrors ?? {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <ExecutiveDialog
      open
      onClose={close}
      busy={busy}
      tone="rose"
      size="lg"
      title={tx("অনুদান বাতিল নিশ্চিতকরণ")}
      eyebrow={donationTitle}
      subtitle={tx("অনুদান বাতিল করলে সক্রিয় এনজিও ক্লেইম অবমুক্ত হবে এবং তালিকাটি আর দৃশ্যমান থাকবে না।")}
      leading={<Ban className="size-5" />}
      footer={
        <>
          <Button type="button" variant="outline" disabled={busy} onClick={close}>
            {tx("ফিরে যান")}
          </Button>
          <HoldConfirm
            type="submit"
            form={formId}
            variant="danger"
            rightIcon={<Send className="size-4" />}
            disabled={busy}
          >
            {busy ? tx("সংরক্ষণ করা হচ্ছে...") : tx("বাতিল নিশ্চিত করুন")}
          </HoldConfirm>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="grid gap-5">
        {error && <Alert tone="danger" title={tx("কার্যক্রম সম্পন্ন করা যায়নি")} description={tx(error)} />}
        <Alert
          tone="warning"
          title={tx("বাতিলের কারণ আবশ্যক")}
          description={tx("অনুদান বাতিল করলে সেটি অপরিবর্তনীয় এবং অনুদানের হিস্ট্রিতে কারণটি স্থায়ীভাবে সংরক্ষিত থাকবে।")}
        />
        <Select
          label={tx("বাতিলের সুনির্দিষ্ট কারণ নির্বাচন করুন")}
          value={cancelReason}
          onChange={(event) => setCancelReason(event.target.value)}
          error={fieldErrors.cancellationReason}
          required
        >
          <option value="">{tx("একটি কারণ নির্বাচন করুন")}</option>
          {CANCELLATION_REASONS_BN.map((reason) => (
            <option key={reason.value} value={reason.value}>
              {tx(reason.label)}
            </option>
          ))}
        </Select>
        <Textarea
          label={tx("অতিরিক্ত মন্তব্য বা ব্যাখ্যা (ঐচ্ছিক)")}
          value={cancelDetails}
          onChange={(event) => setCancelDetails(event.target.value)}
          placeholder={tx("বিস্তারিত নোট লিখুন...")}
        />
      </form>
    </ExecutiveDialog>
  );
}

export function CancelDonationDialog({
  open,
  donationTitle,
  onClose,
  onConfirm,
}: {
  open: boolean;
  donationTitle?: string;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  if (!open) return null;
  return (
    <CancelDonationDialogInner
      donationTitle={donationTitle}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}
