"use client";
import { useUiText } from "@/lib/i18n/use-ui-text";

import { ArrowRight, CheckCircle2, Mail } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { validateEmail } from "@/features/auth/validation";
import { apiRequest } from "@/services/http";
import { ROUTES } from "@/lib/routes";

export function ForgotPasswordForm() {
  const tx = useUiText();
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [serverError, setServerError] = useState<string>();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(undefined);
    const emailError = validateEmail(email);
    if (emailError) {
      setError(emailError);
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest<{ accepted: boolean }>("/api/auth/recovery-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      setSent(true);
    } catch (caught) {
      setServerError(
        caught instanceof Error
          ? caught.message
          : "Recovery request could not be sent right now.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <div className="rounded-3xl border border-brand-100 bg-brand-50 p-6 text-center sm:p-8">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-brand-600 text-white">
          <CheckCircle2 className="size-8" />
        </span>
        <h2 className="mt-5 text-2xl font-black text-brand-800">{tx("Recovery request logged")}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-600">
          {tx("If an active account matches")} <span className="font-bold text-ink-900">{email}</span>,{" "}
          {tx("operators have been notified to help verify and restore access.")}
        </p>
        <Link href={ROUTES.auth.login} className="mt-6 inline-flex font-black text-brand-700 hover:text-brand-800">
          {tx("Back to login")}
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5">
      {serverError && <Alert tone="danger" title={tx("Request failed")} description={tx(serverError)} />}
      <Input
        label={tx("Email address")}
        name="email"
        type="email"
        value={email}
        onChange={(event) => {
          setEmail(event.target.value);
          setError(undefined);
        }}
        placeholder="you@example.com"
        autoComplete="email"
        required
        error={tx(error)}
        leftIcon={<Mail className="size-5" />}
        hint={tx("Use the email connected to your ShareBite BD account.")}
      />
      <Button type="submit" size="lg" fullWidth disabled={submitting} rightIcon={<ArrowRight className="size-5" />}>
        {submitting ? tx("Submitting request...") : tx("Request account recovery")}
      </Button>
    </form>
  );
}
