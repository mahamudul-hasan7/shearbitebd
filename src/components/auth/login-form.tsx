"use client";

import { GlideTabs } from "@/components/motion/glide-tabs";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, UserRound } from "lucide-react";
import { GoogleAuthButton } from "@/components/auth/google-signin-button";
import { PasswordInput } from "@/components/auth/password-input";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { getRoleLandingRoute, useMockAuth } from "@/features/auth/mock-auth";
import { DEMO_ACCOUNTS } from "@/features/auth/demo-accounts";
import { validateLogin } from "@/features/auth/validation";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { UserRole } from "@/lib/constants/roles";
import { ROUTES } from "@/lib/routes";
import styles from "./auth-pages.module.css";

type LoginErrors = Partial<Record<"email" | "password" | "form", string>>;

function getSafeDestination(
  requestedPath: string | null,
  account: { role: UserRole | string },
) {
  const landingRoute = getRoleLandingRoute(account.role as UserRole);
  const roleBase = landingRoute.slice(0, landingRoute.lastIndexOf("/") + 1);
  if (requestedPath?.startsWith(roleBase) && !requestedPath.startsWith("//"))
    return requestedPath;
  return landingRoute;
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  google_not_configured: "Google sign-in is unavailable right now. Use email and password or try again later.",
  google_cancelled: "Google sign-in was cancelled. You can try again or use your email and password.",
  google_state_invalid: "Google sign-in session expired or could not be verified. Please try again.",
  google_failed: "Could not sign in with Google. Try again or use email and password.",
  unverified_conflict:
    "An unverified account with this Gmail already exists. Verify your email or sign in with your password.",
  account_blocked: "This account is disabled or deleted and cannot sign in with Google.",
};

export function LoginForm() {
  const tx = useUiText();
  const searchParams = useSearchParams();
  const { signIn, demoMode } = useMockAuth();
  const form = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState<boolean | undefined>(undefined);
  const [errors, setErrors] = useState<LoginErrors>({});

  useEffect(() => {
    let active = true;
    fetch("/api/auth/providers", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { googleEnabled?: boolean } | null) => {
        if (active && payload && typeof payload.googleEnabled === "boolean") {
          setGoogleEnabled(payload.googleEnabled);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const authErrorParam = searchParams.get("authError");
  const visibleError = errors.form ?? (authErrorParam ? AUTH_ERROR_MESSAGES[authErrorParam] : undefined);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || redirecting) return;
    const validationErrors = validateLogin({ email, password });
    if (validationErrors.email || validationErrors.password) {
      setErrors(validationErrors);
      window.requestAnimationFrame(() =>
        form.current
          ?.querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus(),
      );
      return;
    }
    setLoading(true);
    setErrors({});
    try {
      const account = await signIn({ email: email.trim(), password, remember });
      setRedirecting(true);
      window.location.replace(
        getSafeDestination(searchParams.get("next"), account),
      );
    } catch (error) {
      setErrors({
        form:
          error instanceof Error
            ? error.message
            : tx("Could not sign in. Please try again."),
      });
      setLoading(false);
    }
  }

  return (
    <form
      ref={form}
      onSubmit={handleSubmit}
      noValidate
      className={styles.form}
      aria-busy={loading || redirecting}
    >
      {!visibleError && searchParams.get("account") === "deactivated" && (
        <Alert tone="success" title={tx("Account deactivated. Sign in again to reactivate.")} />
      )}
      {!visibleError && searchParams.get("account") === "deleted" && (
        <Alert tone="success" title={tx("Account deleted. You can register again as a new user.")} />
      )}
      {visibleError && (
        <Alert
          tone="danger"
          title={tx("লগইন ব্যর্থ হয়েছে")}
          description={tx(visibleError)}
        />
      )}
      <fieldset disabled={loading || redirecting}>
        <Input
          label={tx("Email, mobile or username")}
          id="login-email"
          name="email"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={254}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setErrors((previous) => ({
              ...previous,
              email: undefined,
              form: undefined,
            }));
          }}
          placeholder="Email, mobile or username"
          error={errors.email}
          required
          leftIcon={<UserRound size={20} />}
        />
        <PasswordInput
          id="login-password"
          value={password}
          maxLength={256}
          onChange={(event) => {
            setPassword(event.target.value);
            setErrors((previous) => ({
              ...previous,
              password: undefined,
              form: undefined,
            }));
          }}
          error={errors.password}
        />
        <div className={styles.formOptions}>
          <label>
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className="size-4 accent-emerald-600"
            />
            {tx("Keep me signed in")}
          </label>
          <Link href={ROUTES.auth.forgotPassword}>
            {tx("পাসওয়ার্ড ভুলে গেছেন?")}
          </Link>
        </div>
      </fieldset>
      <Button
        type="submit"
        size="lg"
        fullWidth
        disabled={loading || redirecting}
        rightIcon={
          !loading && !redirecting ? (
            <ArrowRight size={18} aria-hidden="true" />
          ) : undefined
        }
        className="rounded-2xl"
      >
        {redirecting
          ? tx("ড্যাশবোর্ডে প্রবেশ করা হচ্ছে...")
          : loading
            ? tx("যাচাই করা হচ্ছে...")
            : tx("Sign in")}
      </Button>
      {googleEnabled && (
        <>
          <div className="flex items-center gap-3 text-xs font-semibold text-muted-600">
            <span className="h-px flex-1 bg-slate-200" />
            <span>{tx("Or continue with")}</span>
            <span className="h-px flex-1 bg-slate-200" />
          </div>
          <GoogleAuthButton
            mode="login"
            nextPath={searchParams.get("next") ?? undefined}
            googleEnabled={googleEnabled}
          />
        </>
      )}
      <p className={styles.signup}>
        {tx("Need an account?")}{" "}
        <Link href={ROUTES.auth.roleSelection}>{tx("Create an account")}</Link>
      </p>
      {process.env.NEXT_PUBLIC_DEMO_BUILD === "true" && demoMode && <div className="liquid-glass-tile rounded-2xl border border-white/85 bg-gradient-to-br from-emerald-50/75 via-white/55 to-teal-50/55 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-950">
            {tx("Try a demo account")}
          </p>
          <span className="text-[11px] font-semibold text-emerald-800/80">
            {tx("1-click fill")}
          </span>
        </div>
        <GlideTabs tone="login" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ...DEMO_ACCOUNTS.map((account) => ({
              key: account.role,
              email: account.email,
              password: account.password,
              label:
                account.role === UserRole.DONOR
                  ? "Donor"
                  : account.role === UserRole.NGO
                    ? "NGO"
                    : "Rider",
            })),
            { key: "ADMIN", email: "admin", password: "admin123", label: "Admin" },
          ].map((account) => {
            const active = email === account.email;
            return (
              <button
                key={account.key}
                type="button"
                disabled={loading || redirecting}
                aria-pressed={active}
                onClick={() => {
                  setEmail(account.email);
                  setPassword(account.password);
                  setErrors({});
                }}
                className={`min-h-10 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  active
                    ? "border-emerald-700 bg-gradient-to-r from-[#022c22] via-[#047857] to-[#059669] text-white shadow-sm"
                    : "border-white/85 bg-white/75 text-slate-800 hover:border-emerald-400 hover:bg-emerald-50/85 hover:text-emerald-950"
                }`}
              >
                {tx(account.label)}
              </button>
            );
          })}
        </GlideTabs>
      </div>}
    </form>
  );
}
