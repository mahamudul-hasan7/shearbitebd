"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, KeyRound, Laptop, LogOut, Mail, ShieldCheck } from "lucide-react";
import { AccountControls } from "./account-controls";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/auth/password-input";
import { validatePassword } from "@/features/auth/validation";
import { useMockAuth } from "@/features/auth/mock-auth";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { apiRequest } from "@/services/http";

interface SessionItem {
  id: string;
  current: boolean;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
}

interface SecurityOverview {
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  googleConnected: boolean;
  hasPassword: boolean;
  passwordUpdatedAt: string | null;
  emailOtpEnabled: boolean;
  googleEnabled: boolean;
  verifiedAction: string | null;
}

function summarizeDevice(ua: string): string {
  const clean = ua || "";
  if (clean.includes("Edg/")) return "Microsoft Edge";
  if (clean.includes("Chrome/")) return "Google Chrome";
  if (clean.includes("Firefox/")) return "Mozilla Firefox";
  if (clean.includes("Safari/") && !clean.includes("Chrome/")) return "Safari";
  return clean.slice(0, 42) || "Browser session";
}

export function AccountSecurityCard() {
  const tx = useUiText();
  const { language } = useLanguage();
  const { refreshSession } = useMockAuth();
  const locale = language === "bn" ? "bn-BD" : "en-BD";

  const [loading, setLoading] = useState(true);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [security, setSecurity] = useState<SecurityOverview | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger" | "info"; text: string } | null>(null);

  const [otpOpen, setOtpOpen] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpVerifying, setOtpVerifying] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [busySession, setBusySession] = useState<string | null>(null);

  const loadSecurity = useCallback(async () => {
    try {
      const data = await apiRequest<{ sessions: SessionItem[]; security: SecurityOverview }>("/api/auth/sessions", {
        cache: "no-store",
      });
      setSessions(data.sessions);
      setSecurity(data.security);
    } catch {
      // Keep page resilient even on transient network interruption.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<{ sessions: SessionItem[]; security: SecurityOverview }>("/api/auth/sessions", {
      cache: "no-store",
    })
      .then((data) => {
        if (!active) return;
        const params = new URLSearchParams(window.location.search);
        if (params.get("accountReview") === "SET_PASSWORD") {
          if (params.get("verified") !== "yes" || data.security.verifiedAction !== "SET_PASSWORD") {
            setFeedback({ tone: "danger", text: tx("Google verification failed. Choose the Google account linked here.") });
          }
          requestAnimationFrame(() => document.querySelector<HTMLElement>("#backup-password")?.scrollIntoView({ block: "center" }));
        }
        setSessions(data.sessions);
        setSecurity(data.security);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tx]);

  async function sendVerifyOtp() {
    setOtpSending(true);
    setFeedback(null);
    try {
      await apiRequest("/api/auth/email-otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "VERIFY_EMAIL" }),
      });
      setOtpOpen(true);
      setFeedback({ tone: "success", text: tx("Verification code sent to your inbox.") });
    } catch (error) {
      setFeedback({ tone: "danger", text: error instanceof Error ? error.message : tx("Request failed") });
    } finally {
      setOtpSending(false);
    }
  }

  async function verifyAccountOtp() {
    setOtpVerifying(true);
    setFeedback(null);
    try {
      await apiRequest("/api/auth/email-otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "VERIFY_EMAIL", code: otpCode }),
      });
      setOtpCode("");
      setOtpOpen(false);
      setFeedback({ tone: "success", text: tx("Email OTP verified successfully.") });
      await Promise.all([loadSecurity(), refreshSession().catch(() => undefined)]);
    } catch (error) {
      setFeedback({ tone: "danger", text: error instanceof Error ? error.message : tx("Request failed") });
    } finally {
      setOtpVerifying(false);
    }
  }

  async function submitPasswordChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);
    const err = validatePassword(newPassword);
    if (err) {
      setFeedback({ tone: "danger", text: tx(err) });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setFeedback({ tone: "danger", text: tx("দুটি পাসওয়ার্ড মিলছে না।") });
      return;
    }
    setSavingPassword(true);
    try {
      await apiRequest("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      setFeedback({ tone: "success", text: tx("Password updated and other devices logged out.") });
      await Promise.all([loadSecurity(), refreshSession().catch(() => undefined)]);
    } catch (error) {
      if (security?.googleConnected && !security.hasPassword) await loadSecurity();
      setFeedback({ tone: "danger", text: error instanceof Error ? tx(error.message) : tx("Request failed") });
    } finally {
      setSavingPassword(false);
    }
  }

  async function revokeOtherSessions() {
    setBusySession("others");
    setFeedback(null);
    try {
      await apiRequest("/api/auth/sessions?scope=others", { method: "DELETE" });
      setFeedback({ tone: "success", text: tx("All other active sessions have been signed out.") });
      await loadSecurity();
    } catch (error) {
      setFeedback({ tone: "danger", text: error instanceof Error ? error.message : tx("Request failed") });
    } finally {
      setBusySession(null);
    }
  }

  async function revokeSingleSession(id: string) {
    setBusySession(id);
    setFeedback(null);
    try {
      await apiRequest(`/api/auth/sessions?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      setFeedback({ tone: "success", text: tx("Selected session has been signed out.") });
      await loadSecurity();
    } catch (error) {
      setFeedback({ tone: "danger", text: error instanceof Error ? error.message : tx("Request failed") });
    } finally {
      setBusySession(null);
    }
  }

  const needsGoogle = security?.googleConnected && !security.hasPassword && security.verifiedAction !== "SET_PASSWORD";
  return (
    <Card className="border-slate-200/90" data-testid="account-security-card">
      <CardHeader
        title={tx("Account security & active sessions")}
        description={tx("Manage email verification, Google Sign-In linking, password hashing, and logged-in devices.")}
      />
      <CardContent className="grid gap-6">
        {feedback && <Alert tone={feedback.tone} title={feedback.text} />}

        {loading || !security ? (
          <p className="text-sm text-muted-600">{tx("Loading security status...")}</p>
        ) : (
          <>
            <div className="grid gap-2.5 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3">
                <div className="flex items-center gap-2 text-xs font-bold text-ink-900">
                  <Mail className="size-4 text-emerald-700" />
                  <span>{tx(security.emailVerified ? "Email verified" : "Unverified email")}</span>
                </div>
                {!security.emailVerified && security.emailOtpEnabled && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={otpSending}
                    onClick={() => void sendVerifyOtp()}
                    className="mt-2.5 h-8 px-2.5 text-xs"
                  >
                    {tx(otpSending ? "Sending code..." : "Verify email now")}
                  </Button>
                )}
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3">
                <div className="flex items-center gap-2 text-xs font-bold text-ink-900">
                  <ShieldCheck className="size-4 text-emerald-700" />
                  <span>{tx(security.googleConnected ? "Google Sign-In linked" : "Continue with Google")}</span>
                </div>
                <p className="mt-1 text-[11px] leading-4 text-muted-600">
                  {tx("Google Sign-In links automatically when signing in with a verified Gmail address.")}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3">
                <div className="flex items-center gap-2 text-xs font-bold text-ink-900">
                  <KeyRound className="size-4 text-emerald-700" />
                  <span>
                    {tx(security.hasPassword ? "Password protected (scrypt)" : "Google-only sign-in (no password set)")}
                  </span>
                </div>
              </div>
            </div>

            {otpOpen && !security.emailVerified && (
              <div className="flex flex-wrap items-end gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                <div className="min-w-44 flex-1">
                  <Input
                    label={tx("6-digit verification code")}
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="123456"
                  />
                </div>
                <Button type="button" size="sm" disabled={otpVerifying || otpCode.length !== 6} onClick={() => void verifyAccountOtp()}>
                  {tx(otpVerifying ? "Verifying..." : "Verify code")}
                </Button>
              </div>
            )}

            <div id="backup-password">
              {needsGoogle ? (
                <div className="grid gap-2">
                  <p className="text-sm font-bold text-ink-900">{tx("Set backup password")}</p>
                  <Button variant="outline" disabled={!security.googleEnabled}
                    onClick={() => window.location.assign("/api/auth/google/start?mode=reauth&action=SET_PASSWORD")}>
                    {tx("Verify with Google")}
                  </Button>
                  {!security.googleEnabled && <p className="text-sm">{tx("Google verification is unavailable. Contact the administrator.")}</p>}
                </div>
              ) : (
                <form onSubmit={submitPasswordChange} className="grid gap-3 rounded-xl border border-slate-200/80 bg-white/80 p-4">
                  <p className="text-sm font-bold text-ink-900">{tx("Change or set backup password")}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {security.hasPassword && (
                      <PasswordInput
                        label={tx("Current password")}
                        name="currentPassword"
                        value={currentPassword}
                        onChange={(event) => setCurrentPassword(event.target.value)}
                        autoComplete="current-password"
                        containerClassName="sm:col-span-2"
                      />
                    )}
                    <PasswordInput
                      label={tx("New password")}
                      name="newPassword"
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      autoComplete="new-password"
                    />
                    <PasswordInput
                      label={tx("Confirm new password")}
                      name="confirmNewPassword"
                      value={confirmNewPassword}
                      onChange={(event) => setConfirmNewPassword(event.target.value)}
                      autoComplete="new-password"
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" disabled={savingPassword}>
                      {tx(
                        savingPassword
                          ? "Updating password..."
                          : security.hasPassword
                            ? "Change password"
                            : "Set backup password",
                      )}
                    </Button>
                  </div>
                </form>
              )}
            </div>

            <div className="grid gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-ink-900">{tx("Active sessions & devices")}</p>
                {sessions.length > 1 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busySession !== null}
                    leftIcon={<LogOut className="size-3.5" />}
                    onClick={() => void revokeOtherSessions()}
                  >
                    {tx("Log out other devices")}
                  </Button>
                )}
              </div>
              <div className="divide-y divide-slate-200/80 rounded-xl border border-slate-200/80 bg-white/80">
                {sessions.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-700">
                        <Laptop className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-xs font-bold text-ink-900">
                            {summarizeDevice(item.userAgent)}
                          </span>
                          {item.current && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              <CheckCircle2 className="size-3" />
                              {tx("Current device")}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-600">
                          {new Date(item.createdAt).toLocaleString(locale, {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </p>
                      </div>
                    </div>
                    {!item.current && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busySession !== null}
                        onClick={() => void revokeSingleSession(item.id)}
                      >
                        {tx("Log out this session")}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <AccountControls security={security} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
