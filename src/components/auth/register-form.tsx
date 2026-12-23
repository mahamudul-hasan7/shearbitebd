"use client";
import { createRequestId } from "@/lib/request-id";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { AccountCreatedCelebration } from "@/components/auth/account-created-celebration";
import { AuthProgress } from "@/components/auth/auth-progress";
import { GoogleAuthButton } from "@/components/auth/google-signin-button";
import { PasswordInput } from "@/components/auth/password-input";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { LocationPicker } from "@/components/maps/location-picker";
import { useMockAuth } from "@/features/auth/mock-auth";
import {
  INITIAL_REGISTRATION_DATA,
  type RegistrationData,
  type RegistrationErrors,
  type RegistrationRole,
} from "@/features/auth/types";
import {
  hasErrors,
  validateRegistrationStep,
} from "@/features/auth/validation";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { UserRole } from "@/lib/constants/roles";
import { ROUTES } from "@/lib/routes";
import styles from "./auth-pages.module.css";

const steps = [
  { label: "Account details", shortLabel: "Account" },
  { label: "Profile details", shortLabel: "Details" },
  { label: "Review and consent", shortLabel: "Review" },
  { label: "Account created", shortLabel: "Complete" },
];

const roleNames = {
  donor: "Food donor",
  ngo: "NGO",
  volunteer: "Volunteer",
} as const;

export function RegisterForm() {
  const tx = useUiText();
  const searchParams = useSearchParams();
  const rawRole = searchParams.get("role")?.toLowerCase();
  const initialRole: RegistrationRole =
    rawRole === "ngo" || rawRole === "volunteer" ? rawRole : "donor";
  const [role, setRole] = useState<RegistrationRole>(initialRole);
  const [currentStep, setCurrentStep] = useState(1);
  const [data, setData] = useState<RegistrationData>(INITIAL_REGISTRATION_DATA);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [errors, setErrors] = useState<RegistrationErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState<boolean | undefined>(undefined);
  const [emailOtpEnabled, setEmailOtpEnabled] = useState(false);
  const [pendingGoogle, setPendingGoogle] = useState<{
    email: string;
    name: string;
    picture: string | null;
    role: RegistrationRole | null;
  } | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpFeedback, setOtpFeedback] = useState<{ tone: "success" | "danger" | "info"; text: string } | null>(null);
  const [emailVerificationToken, setEmailVerificationToken] = useState("");
  const [verifiedEmailAddress, setVerifiedEmailAddress] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { refreshSession, demoMode } = useMockAuth();
  const usingGoogle = Boolean(pendingGoogle);
  const emailVerifiedForInput = Boolean(
    emailVerificationToken &&
      verifiedEmailAddress &&
      verifiedEmailAddress === data.email.trim().toLowerCase(),
  );

  useEffect(() => {
    let active = true;
    fetch("/api/auth/providers", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          payload: {
            googleEnabled?: boolean;
            emailOtpEnabled?: boolean;
            pendingGoogle?: {
              email: string;
              name: string;
              picture: string | null;
              role: RegistrationRole | null;
            } | null;
          } | null,
        ) => {
          if (!active || !payload) return;
          if (typeof payload.googleEnabled === "boolean") setGoogleEnabled(payload.googleEnabled);
          if (typeof payload.emailOtpEnabled === "boolean") setEmailOtpEnabled(payload.emailOtpEnabled);
          if (payload.pendingGoogle) {
            setPendingGoogle(payload.pendingGoogle);
            const g = payload.pendingGoogle;
            if (g.role) setRole(g.role);
            setData((current) => ({
              ...current,
              email: g.email,
              fullName: current.fullName || g.name,
            }));
          }
        },
      )
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown]);
  const userRole =
    role === "ngo"
      ? UserRole.NGO
      : role === "volunteer"
        ? UserRole.VOLUNTEER
        : UserRole.DONOR;

  function updateField(
    event: ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >,
  ) {
    const { name, value } = event.target;
    setData((current) => ({ ...current, [name]: value }));
    if (name === "email") {
      setEmailVerificationToken("");
      setVerifiedEmailAddress("");
      setOtpCode("");
      setOtpFeedback(null);
    }
    setErrors((current) => ({
      ...current,
      [name]: undefined,
      form: undefined,
    }));
  }

  async function clearPendingGoogle() {
    await fetch("/api/auth/google/pending", { method: "DELETE" }).catch(() => undefined);
    setPendingGoogle(null);
    setData((current) => ({ ...current, email: "", fullName: "" }));
    setErrors({});
  }

  async function sendRegisterOtp() {
    setOtpSending(true);
    setOtpFeedback(null);
    try {
      const response = await fetch("/api/auth/email-otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: data.email.trim(), purpose: "REGISTER" }),
      });
      const result = (await response.json()) as { cooldownSeconds?: number; error?: string };
      if (!response.ok) {
        setOtpFeedback({ tone: "danger", text: result.error || tx("Request failed") });
        return;
      }
      setOtpCooldown(result.cooldownSeconds ?? 45);
      setOtpFeedback({ tone: "info", text: tx("Verification code sent to your inbox.") });
    } catch {
      setOtpFeedback({ tone: "danger", text: tx("Could not reach the server. Check your connection and try again.") });
    } finally {
      setOtpSending(false);
    }
  }

  async function verifyRegisterOtp() {
    setOtpVerifying(true);
    setOtpFeedback(null);
    try {
      const cleanEmail = data.email.trim().toLowerCase();
      const response = await fetch("/api/auth/email-otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, purpose: "REGISTER", code: otpCode }),
      });
      const result = (await response.json()) as { verificationToken?: string; error?: string };
      if (!response.ok || !result.verificationToken) {
        setOtpFeedback({ tone: "danger", text: result.error || tx("Request failed") });
        return;
      }
      setEmailVerificationToken(result.verificationToken);
      setVerifiedEmailAddress(cleanEmail);
      setOtpFeedback({ tone: "success", text: tx("Email OTP verified successfully.") });
    } catch {
      setOtpFeedback({ tone: "danger", text: tx("Could not reach the server. Check your connection and try again.") });
    } finally {
      setOtpVerifying(false);
    }
  }

  function focusHeading() {
    window.requestAnimationFrame(() => {
      headingRef.current?.focus({ preventScroll: true });
      headingRef.current?.scrollIntoView({
        block: "start",
        behavior: "instant",
      });
    });
  }

  function goToStep(step: number) {
    setCurrentStep(step);
    setErrors({});
    focusHeading();
  }

  function validateStep(step: number) {
    const nextErrors = validateRegistrationStep({
      step,
      role,
      data,
      termsAccepted,
      skipPassword: usingGoogle,
    });
    if (!hasErrors(nextErrors)) return true;
    setCurrentStep(step);
    setErrors(nextErrors);
    window.requestAnimationFrame(() => {
      formRef.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
    });
    return false;
  }

  function goNext() {
    if (validateStep(currentStep)) goToStep(currentStep + 1);
  }

  function applyDemoPreset() {
    const suffix = createRequestId().slice(0, 8);
    const digits = String(Math.floor(Math.random() * 100_000_000)).padStart(
      8,
      "0",
    );
    setData({
      ...INITIAL_REGISTRATION_DATA,
      fullName: "Demo " + roleNames[role],
      email: `demo.${role}.${suffix}@example.test`,
      phone: "017" + digits,
      password: "Demo1234",
      confirmPassword: "Demo1234",
      organizationName: "Sample organization",
      registrationNumber: "DEMO-" + suffix,
      address: "Sample address, Dhaka",
      coordinates:
        role === "volunteer" ? null : { latitude: 23.7979, longitude: 90.4496 },
      notes: "Sample profile for a registration demonstration.",
    });
    setErrors({});
    setTermsAccepted(false);
    goToStep(1);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    if (currentStep < 3) {
      goNext();
      return;
    }
    for (const step of [1, 2, 3]) {
      if (!validateStep(step)) return;
    }
    if (!usingGoogle && emailOtpEnabled && !emailVerifiedForInput) {
      setErrors({ form: tx("Verify the 6-digit code sent to your email before creating the account.") });
      focusHeading();
      return;
    }
    setIsSubmitting(true);
    setErrors({});
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: data.email,
          password: data.password,
          useGoogle: usingGoogle,
          emailVerificationToken: !usingGoogle && emailVerifiedForInput ? emailVerificationToken : undefined,
          fullName: data.fullName,
          organizationName: data.organizationName,
          phone: data.phone,
          role: userRole,
          termsAccepted,
          details: {
            address: data.address,
            coordinates: role !== "volunteer" ? data.coordinates : undefined,
            city: data.city,
            donorType: data.donorType,
            organizationName: data.organizationName,
            registrationNumber: data.registrationNumber,
            beneficiaryType: data.beneficiaryType,
            transportMethod: data.transport,
            availability: data.availability,
            notes: data.notes,
          },
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) setCurrentStep(1);
        setErrors({
          form:
            result.error ||
            tx("Could not create the account. Please try again."),
        });
        focusHeading();
        return;
      }
      const session = await refreshSession().catch(() => null);
      setSessionReady(Boolean(session));
      setCurrentStep(4);
      focusHeading();
    } catch {
      setErrors({
        form: tx(
          "Could not reach the server. Check your connection and try again.",
        ),
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  if (currentStep === 4) {
    return (
      <AccountCreatedCelebration
        steps={steps}
        role={role}
        userRole={userRole}
        roleLabel={roleNames[role]}
        data={data}
        sessionReady={sessionReady}
        headingRef={headingRef}
      />
    );
  }

  return (
    <div className={styles.form}>
      <AuthProgress steps={steps} current={currentStep} />
      <div>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-bold leading-snug text-ink-900"
        >
          {tx(
            currentStep === 1
              ? "Create your account"
              : currentStep === 2
                ? "Tell us how you will help"
                : "Review your details",
          )}
        </h1>
        <p className="mt-1 text-sm leading-6 text-muted-600">
          {tx(
            currentStep === 1
              ? usingGoogle ? "Check your name and add a phone number." : "Start with your contact details and a password."
              : currentStep === 2
                ? "These details help coordinate food collection and delivery."
                : "Check your details before creating the account.",
          )}
        </p>
      </div>
      {currentStep === 1 && !usingGoogle && googleEnabled && (
        <div className="grid gap-3">
          <GoogleAuthButton mode="register" role={role} googleEnabled={googleEnabled} />
          <div className="flex items-center gap-3 text-xs font-semibold text-muted-600">
            <span className="h-px flex-1 bg-slate-200" />
            <span>{tx("Or register with email")}</span>
            <span className="h-px flex-1 bg-slate-200" />
          </div>
        </div>
      )}
      {usingGoogle && pendingGoogle && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/85 p-3.5 text-sm">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-bold text-emerald-950">
              <ShieldCheck className="size-4 shrink-0 text-emerald-700" />
              <span>{tx("Gmail verified via Google")}</span>
            </div>
            <p className="mt-0.5 truncate text-xs text-emerald-800">{pendingGoogle.email}</p>
            <p className="mt-1 text-xs text-emerald-900/80">
              {tx("Your verified Gmail identity is linked. Complete your role, mobile number, and location to finish.")}
            </p>
          </div>
          <Button type="button" size="sm" variant="ghost" onClick={() => void clearPendingGoogle()}>
            {tx("Use another Google account")}
          </Button>
        </div>
      )}
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        noValidate
        className={styles.form}
        aria-busy={isSubmitting}
      >
        {errors.form && (
          <Alert
            tone="danger"
            title={tx("Account could not be created")}
            description={tx(errors.form)}
          />
        )}
        <fieldset disabled={isSubmitting}>
          {currentStep === 1 && (
            <div className="grid min-w-0 gap-3.5 sm:grid-cols-2">
              <Select
                label={tx("Choose your role")}
                name="role"
                value={role}
                onChange={(event) => {
                  setRole(event.target.value as RegistrationRole);
                  setTermsAccepted(false);
                  setErrors({});
                }}
              >
                <option value="donor">{tx("Food donor")}</option>
                <option value="ngo">{tx("NGO")}</option>
                <option value="volunteer">{tx("Volunteer")}</option>
              </Select>
              <Input
                label={
                  role === "ngo"
                    ? tx("দায়িত্বপ্রাপ্ত কর্মকর্তার পুরো নাম")
                    : tx("আপনার পুরো নাম")
                }
                name="fullName"
                value={data.fullName}
                onChange={updateField}
                required
                maxLength={120}
                autoComplete="name"
                error={errors.fullName}
                leftIcon={<UserRound size={20} />}
              />
              <Input
                label={tx("Email address")}
                name="email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                value={data.email}
                onChange={updateField}
                readOnly={usingGoogle}
                required
                maxLength={254}
                error={errors.email}
                leftIcon={<Mail size={20} />}
              />
              <Input
                label={tx("Mobile number")}
                name="phone"
                type="tel"
                autoComplete="tel"
                value={data.phone}
                onChange={updateField}
                required
                error={errors.phone}
                placeholder="01712345678"
                leftIcon={<Phone size={20} />}
              />
              {!usingGoogle && (
                <>
                  <PasswordInput
                    label={tx("Create a password")}
                    name="password"
                    value={data.password}
                    onChange={updateField}
                    autoComplete="new-password"
                    maxLength={256}
                    error={errors.password}
                    hint={tx(
                      "Use at least 8 characters, including a letter and a number.",
                    )}
                  />
                  <PasswordInput
                    label={tx("Confirm password")}
                    name="confirmPassword"
                    value={data.confirmPassword}
                    onChange={updateField}
                    autoComplete="new-password"
                    maxLength={256}
                    error={errors.confirmPassword}
                  />
                </>
              )}
            </div>
          )}
          {currentStep === 2 && (
            <div className="grid min-w-0 gap-5 sm:grid-cols-2">
              {role === "donor" && (
                <Select
                  label={tx("Donor type")}
                  name="donorType"
                  value={data.donorType}
                  onChange={updateField}
                  error={errors.donorType}
                >
                  <option value="individual">{tx("Individual")}</option>
                  <option value="cafeteria">{tx("Cafeteria")}</option>
                  <option value="restaurant">{tx("Restaurant")}</option>
                  <option value="bakery">{tx("Bakery")}</option>
                  <option value="event_organizer">
                    {tx("Event organizer")}
                  </option>
                </Select>
              )}
              {role !== "volunteer" && (
                <Input
                  label={tx(
                    role === "ngo"
                      ? "Organization name"
                      : "Organization name (optional)",
                  )}
                  name="organizationName"
                  value={data.organizationName}
                  onChange={updateField}
                  required={role === "ngo"}
                  maxLength={160}
                  autoComplete="organization"
                  error={errors.organizationName}
                  containerClassName={
                    role === "ngo" ? "sm:col-span-2" : undefined
                  }
                />
              )}
              {role === "ngo" && (
                <>
                  <Input
                    label={tx("Registration or licence number")}
                    name="registrationNumber"
                    value={data.registrationNumber}
                    onChange={updateField}
                    required
                    maxLength={160}
                    error={errors.registrationNumber}
                  />
                  <Select
                    label={tx("Who do you support?")}
                    name="beneficiaryType"
                    value={data.beneficiaryType}
                    onChange={updateField}
                    error={errors.beneficiaryType}
                  >
                    <option value="shelter">
                      {tx("Shelters and orphanages")}
                    </option>
                    <option value="community">{tx("Local communities")}</option>
                    <option value="students">{tx("Students")}</option>
                    <option value="other">{tx("Other")}</option>
                  </Select>
                </>
              )}
              {role === "volunteer" && (
                <>
                  <Select
                    label={tx("Transport method")}
                    name="transport"
                    value={data.transport}
                    onChange={updateField}
                    error={errors.transport}
                  >
                    <option value="walking">{tx("Walking")}</option>
                    <option value="bicycle">{tx("Bicycle")}</option>
                    <option value="motorcycle">{tx("Motorcycle")}</option>
                    <option value="van">{tx("Van")}</option>
                    <option value="car">{tx("Car")}</option>
                  </Select>
                  <Select
                    label={tx("Availability")}
                    name="availability"
                    value={data.availability}
                    onChange={updateField}
                    error={errors.availability}
                  >
                    <option value="weekends">{tx("Weekends")}</option>
                    <option value="weekdays">{tx("Weekdays")}</option>
                    <option value="evenings">{tx("Evenings")}</option>
                    <option value="flexible">{tx("Flexible")}</option>
                  </Select>
                </>
              )}
              <Input
                label={tx("City or district")}
                name="city"
                value={data.city}
                onChange={updateField}
                required={role !== "donor"}
                maxLength={160}
                autoComplete="address-level2"
                error={errors.city}
                containerClassName="sm:col-span-2"
              />
              <Textarea
                label={tx(
                  role === "donor"
                    ? "Pickup address"
                    : role === "ngo"
                      ? "Organization address"
                      : "Preferred service area",
                )}
                name="address"
                value={data.address}
                onChange={updateField}
                required
                maxLength={500}
                autoComplete="street-address"
                error={errors.address}
                containerClassName="sm:col-span-2"
              />
              {role !== "volunteer" && (
                <div className="min-w-0 sm:col-span-2">
                  <LocationPicker
                    required
                    value={data.coordinates}
                    error={errors.coordinates}
                    onChange={(coordinates) => {
                      setData((current) => ({ ...current, coordinates }));
                      setErrors((current) => ({
                        ...current,
                        coordinates: undefined,
                        form: undefined,
                      }));
                    }}
                  />
                </div>
              )}
              <Textarea
                label={tx(
                  role === "ngo"
                    ? "Food distribution capacity"
                    : "Additional details (optional)",
                )}
                name="notes"
                value={data.notes}
                onChange={updateField}
                required={role === "ngo"}
                maxLength={500}
                error={errors.notes}
                containerClassName="sm:col-span-2"
              />
            </div>
          )}
          {currentStep === 3 && (
            <>
              <dl className={styles.review}>
                {[
                  [tx("Role"), tx(roleNames[role])],
                  [tx("Name"), data.fullName],
                  [tx("Email address"), data.email],
                  [tx("Mobile number"), data.phone],
                  [tx("Address"), data.address],
                  ...(role !== "volunteer" && data.coordinates
                    ? [
                        [
                          tx("Map location pin"),
                          `${data.coordinates.latitude}, ${data.coordinates.longitude}`,
                        ],
                      ]
                    : []),
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              {role === "donor" ? <Alert tone="info" title={tx("Account review")} description={tx("Save a draft now. Submit your document for approval before publishing.")} /> : (
                <Alert
                  tone="info"
                  title={tx("Account review")}
                  description={tx(
                    "Upload your document below. An administrator will review your account before you can claim or deliver food.",
                  )}
                />
              )}
              {usingGoogle ? (
                <Alert
                  tone="success"
                  title={tx("Gmail verified via Google")}
                  description={tx("Email verified via Google Sign-In")}
                />
              ) : emailOtpEnabled ? (
                <div className="grid gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-ink-900">
                      <KeyRound className="size-4 text-emerald-700" />
                      <span>{tx("Email verification (6-digit OTP)")}</span>
                    </div>
                    {emailVerifiedForInput && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-bold text-white">
                        <CheckCircle2 className="size-3.5" />
                        {tx("Email verified")}
                      </span>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-muted-600">
                    {tx("Send a 6-digit verification code to confirm real ownership of your Gmail or email address.")}
                  </p>
                  {otpFeedback && <Alert tone={otpFeedback.tone} title={otpFeedback.text} />}
                  {!emailVerifiedForInput && (
                    <div className="flex flex-wrap items-end gap-2.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={otpSending || otpCooldown > 0}
                        onClick={() => void sendRegisterOtp()}
                      >
                        {otpSending
                          ? tx("Sending code...")
                          : otpCooldown > 0
                            ? tx("Wait {0}s to resend", otpCooldown)
                            : tx(otpFeedback ? "Resend code" : "Send verification code")}
                      </Button>
                      <div className="min-w-36 flex-1">
                        <Input
                          label={tx("6-digit verification code")}
                          inputMode="numeric"
                          maxLength={6}
                          value={otpCode}
                          onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                          placeholder="123456"
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        disabled={otpVerifying || otpCode.length !== 6}
                        onClick={() => void verifyRegisterOtp()}
                      >
                        {tx(otpVerifying ? "Verifying..." : "Verify code")}
                      </Button>
                    </div>
                  )}
                </div>
              ) : null}
              <Checkbox
                label={tx(
                  "I confirm my details and accept the food-sharing terms.",
                )}
                description={tx(
                  "Provide accurate food information and coordinate safe handovers with the other participants.",
                )}
                name="terms"
                checked={termsAccepted}
                onChange={(event) => {
                  setTermsAccepted(event.target.checked);
                  setErrors((current) => ({ ...current, terms: undefined }));
                }}
                error={errors.terms}
              />
            </>
          )}
        </fieldset>
        <div className={styles.navigation}>
          {currentStep > 1 ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={isSubmitting}
              leftIcon={<ArrowLeft size={17} />}
              onClick={() => goToStep(currentStep - 1)}
            >
              {tx("Back")}
            </Button>
          ) : (
            <Link
              href={ROUTES.auth.login}
              className="py-3 text-sm font-semibold text-emerald-700"
            >
              {tx("Sign in instead")}
            </Link>
          )}
          {currentStep < 3 ? (
            <Button
              type="submit"
              size="lg"
              rightIcon={<ArrowRight size={17} />}
              className="rounded-2xl"
            >
              {tx("Continue")}
            </Button>
          ) : (
            <Button
              type="submit"
              size="lg"
              disabled={isSubmitting}
              rightIcon={<CheckCircle2 size={18} />}
              className="rounded-2xl"
            >
              {tx(isSubmitting ? "Creating your account..." : "Create account")}
            </Button>
          )}
        </div>
      </form>
      {process.env.NEXT_PUBLIC_DEMO_BUILD === "true" && demoMode && <details className={styles.demo}>
        <summary>{tx("Try sample registration details")}</summary>
        <p>
          {tx(
            "Fill sample details for a demonstration. Review them before submitting.",
          )}
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting}
          onClick={applyDemoPreset}
        >
          {tx("Fill sample details")}
        </Button>
      </details>}
    </div>
  );
}
