"use client";
import { useUiText } from "@/lib/i18n/use-ui-text";

import { ArrowRight, CheckCircle2, KeyRound, Mail } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/auth/password-input";
import { validateEmail, validatePassword } from "@/features/auth/validation";
import { apiRequest } from "@/services/http";
import { ROUTES } from "@/lib/routes";

export function ForgotPasswordForm() {
  const tx = useUiText();
  const [emailOtpEnabled, setEmailOtpEnabled] = useState(false);
  const [mode, setMode] = useState<"otp" | "admin">("admin");
  const [otpStage, setOtpStage] = useState<"request" | "verify" | "done">("request");
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string>();
  const [serverError, setServerError] = useState<string>();

  useEffect(() => {
    let active = true;
    fetch("/api/auth/providers", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { emailOtpEnabled?: boolean } | null) => {
        if (active && payload?.emailOtpEnabled) {
          setEmailOtpEnabled(true);
          setMode("otp");
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  async function handleAdminRecovery(event: FormEvent<HTMLFormElement>) {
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

  async function handleSendOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(undefined);
    const emailError = validateEmail(email);
    if (emailError) {
      setError(emailError);
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest("/api/auth/forgot-password/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      setOtpStage("verify");
    } catch (caught) {
      setServerError(caught instanceof Error ? caught.message : tx("Request failed"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetWithOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(undefined);
    const passwordErr = validatePassword(newPassword);
    if (passwordErr) {
      setServerError(passwordErr);
      return;
    }
    if (newPassword !== confirmPassword) {
      setServerError("দুটি পাসওয়ার্ড মিলছে না।");
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest("/api/auth/forgot-password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), code, newPassword }),
      });
      setOtpStage("done");
    } catch (caught) {
      setServerError(caught instanceof Error ? caught.message : tx("Request failed"));
    } finally {
      setSubmitting(false);
    }
  }

  if (otpStage === "done") {
    return (
      <div className="rounded-3xl border border-brand-100 bg-brand-50 p-6 text-center sm:p-8">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-brand-600 text-white">
          <CheckCircle2 className="size-8" />
        </span>
        <h2 className="mt-5 text-2xl font-black text-brand-800">{tx("Password updated successfully")}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-600">
          {tx(
            "Your password has been updated and older sessions were signed out. Sign in with your new password.",
          )}
        </p>
        <Link href={ROUTES.auth.login} className="mt-6 inline-flex font-black text-brand-700 hover:text-brand-800">
          {tx("Sign in now")}
        </Link>
      </div>
    );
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
    <div className="grid gap-5">
      {emailOtpEnabled && (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={mode === "otp" ? "primary" : "outline"}
            onClick={() => {
              setMode("otp");
              setServerError(undefined);
            }}
          >
            {tx("Reset password with Email OTP")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "admin" ? "primary" : "outline"}
            onClick={() => {
              setMode("admin");
              setServerError(undefined);
            }}
          >
            {tx("Ask administrator for help")}
          </Button>
        </div>
      )}

      {mode === "otp" && otpStage === "verify" ? (
        <form onSubmit={handleResetWithOtp} noValidate className="grid gap-4">
          {serverError && <Alert tone="danger" title={tx("Request failed")} description={tx(serverError)} />}
          <Alert tone="info" title={tx("Verification code sent to your inbox.")} />
          <Input
            label={tx("Enter 6-digit OTP code")}
            name="otp"
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="123456"
            required
            leftIcon={<KeyRound className="size-5" />}
          />
          <PasswordInput
            label={tx("New password")}
            name="newPassword"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            autoComplete="new-password"
          />
          <PasswordInput
            label={tx("Confirm new password")}
            name="confirmPassword"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            autoComplete="new-password"
          />
          <Button type="submit" size="lg" fullWidth disabled={submitting} rightIcon={<ArrowRight className="size-5" />}>
            {tx(submitting ? "Updating password..." : "Update password")}
          </Button>
        </form>
      ) : (
        <form
          onSubmit={mode === "otp" ? handleSendOtp : handleAdminRecovery}
          noValidate
          className="grid gap-5"
        >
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
            {mode === "otp"
              ? tx(submitting ? "Sending code..." : "Send reset code")
              : tx(submitting ? "Submitting request..." : "Request account recovery")}
          </Button>
        </form>
      )}
    </div>
  );
}
