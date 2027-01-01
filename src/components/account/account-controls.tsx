"use client";

import { HoldConfirm } from "@/components/motion/hold-confirm";
import { useEffect, useState, type FormEvent } from "react";
import { ChevronRight, PauseCircle, Trash2 } from "lucide-react";
import { PasswordInput } from "@/components/auth/password-input";
import { Alert } from "@/components/ui/alert";
import { Button, ButtonLink } from "@/components/ui/button";
import { ExecutiveDialog } from "@/components/ui/executive-dialog";
import { Input } from "@/components/ui/input";
import { useMockAuth } from "@/features/auth/mock-auth";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { ROUTES } from "@/lib/routes";
import { apiRequest } from "@/services/http";
import type { AccountAction } from "@/lib/db/account-lifecycle";

interface Options {
  hasPassword: boolean;
  googleConnected: boolean;
  googleEnabled: boolean;
  verifiedAction: string | null;
}

type Work = { activeRescues: number; awaitingDistribution: number; openDonations: number; openRequests: number };

export function AccountControls({ security }: { security: Options }) {
  const tx = useUiText();
  const { session } = useMockAuth();
  const [action, setAction] = useState<AccountAction | null>(() => {
    if (typeof window === "undefined") return null;
    const requested = new URLSearchParams(window.location.search).get("accountReview");
    return requested === "DELETE" || requested === "DEACTIVATE" ? requested : null;
  });

  function close() {
    const url = new URL(window.location.href);
    url.searchParams.delete("accountReview");
    url.searchParams.delete("verified");
    window.history.replaceState(window.history.state, "", url);
    setAction(null);
  }

  return (
    <div id="account-controls" className="divide-y divide-slate-200/80 border-t border-slate-200/80">
      {(["DEACTIVATE", "DELETE"] as const).map((kind) => {
        const remove = kind === "DELETE";
        const Icon = remove ? Trash2 : PauseCircle;
        return (
          <button
            key={kind}
            type="button"
            data-testid={remove ? "account-delete" : "account-deactivate"}
            className="flex w-full items-center gap-3 rounded-lg px-1 py-3.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-600"
            onClick={() => setAction(kind)}
          >
            <Icon aria-hidden className={remove ? "size-5 shrink-0 text-rose-700" : "size-5 shrink-0 text-slate-600"} />
            <span className="flex-1">
              <span className={remove ? "text-sm font-bold text-rose-700" : "text-sm font-bold text-ink-900"}>
                {tx(remove ? "Delete account" : "Deactivate account")}
              </span>
              <span className="mt-0.5 block text-xs leading-5 text-muted-600">
                {tx(remove ? "Permanently close this account." : "Sign in again to reactivate.")}
              </span>
            </span>
            <ChevronRight aria-hidden className="size-4 shrink-0 text-slate-500" />
          </button>
        );
      })}
      {action && session && <Review action={action} security={security} role={session.role} close={close} />}
    </div>
  );
}

function Review({ action, security, role, close }: {
  action: AccountAction; security: Options; role: string; close: () => void;
}) {
  const tx = useUiText();
  const remove = action === "DELETE";
  const [work, setWork] = useState<Work>();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(security.verifiedAction === action);
  const [error, setError] = useState(() =>
    new URLSearchParams(window.location.search).get("verified") === "no"
      ? "Google verification failed. Choose the Google account linked here." : "",
  );

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<Work>("/api/auth/account", { signal: controller.signal })
      .then(setWork)
      .catch(() => {
        if (!controller.signal.aborted) setError("Could not check active work. Close this window and try again.");
      });
    return () => controller.abort();
  }, []);

  const blocked = work && (work.activeRescues || work.openDonations || work.openRequests);
  const waiting = role === "VOLUNTEER" && work ? work.awaitingDistribution : 0;
  const canConfirm = work && !blocked && (verified || (security.hasPassword && password.length > 0)) &&
    (!remove || confirmation === "DELETE");

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (!canConfirm || busy) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest("/api/auth/account", {
        method: "POST",
        body: JSON.stringify({
          action, confirmation: remove ? confirmation : action,
          method: verified ? "google" : "password",
          password: verified ? undefined : password,
        }),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
      setPassword("");
      setVerified(false);
      setBusy(false);
      return;
    }
    try {
      if (typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel("sharebite-auth");
        channel.postMessage("changed");
        channel.close();
      }
    } finally {
      window.location.replace(remove ? "/login?account=deleted" : "/login?account=deactivated");
    }
  }

  return (
    <ExecutiveDialog
      size="sm" tone={remove ? "rose" : "slate"} busy={busy} onClose={close}
      title={tx(remove ? "Delete account" : "Deactivate account")} testId="account-review"
    >
      <form className="grid gap-4" onSubmit={confirm}>
        {error && <Alert tone="danger" title={tx(error)} />}
        {!work && !error && <p role="status">{tx("Checking active work…")}</p>}
        {blocked ? (
          <>
            {waiting > 0 && (
              <>
                <Alert tone="warning" title={tx("Delivery is complete. Wait for the NGO to record distribution before changing your account.")} />
                <ButtonLink href={ROUTES.volunteer.history}>{tx("View mission history")}</ButtonLink>
              </>
            )}
            {(work.activeRescues > waiting || work.openDonations > 0 || work.openRequests > 0) && (
              <Alert tone="warning" title={tx("Finish or close your active work first.")} />
            )}
            {work.activeRescues > waiting && (
              <ButtonLink href={role === "VOLUNTEER" ? ROUTES.volunteer.dashboard : role === "NGO" ? ROUTES.ngo.claims : ROUTES.donor.donations}>
                {tx("View active rescues")}
              </ButtonLink>
            )}
            {work.openDonations > 0 && !work.activeRescues && <ButtonLink href={ROUTES.donor.donations}>{tx("View open donations")}</ButtonLink>}
            {work.openRequests > 0 && <ButtonLink href={ROUTES.ngo.requests}>{tx("View open requests")}</ButtonLink>}
          </>
        ) : work && (
          <>
            <p className="text-sm leading-6 text-slate-700">
              {tx(remove
                ? "This cannot be undone. Your profile, contact details and verification files will be removed. Rescue history, evidence and reviews will remain. You can register again as a new user."
                : "You will be signed out everywhere. Your profile and contributions will stay saved. Sign in again to reactivate.")}
            </p>
            {verified ? (
              <Alert tone="success" title={tx("Google identity confirmed")} />
            ) : (
              <>
                {security.hasPassword && (
                  <PasswordInput label={tx("Current password")} name="verifyPassword" value={password}
                    onChange={(event) => setPassword(event.target.value)} minLength={1} maxLength={256} />
                )}
                {security.googleConnected && security.googleEnabled && (
                  <Button variant="outline" disabled={busy}
                    onClick={() => window.location.assign("/api/auth/google/start?mode=reauth&action=" + action)}>
                    {tx("Verify with Google")}
                  </Button>
                )}
                {!security.hasPassword && !security.googleEnabled &&
                  <Alert tone="warning" title={tx("Google verification is unavailable. Contact the administrator.")} />}
              </>
            )}
            {remove && (verified || security.hasPassword) && (
              <Input label={tx("Type DELETE to confirm")} autoComplete="off" name="confirmation"
                value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
            )}
          </>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={close} disabled={busy}>{tx("Cancel")}</Button>
          {work && !blocked && (verified || security.hasPassword) && (
            <HoldConfirm type="submit" variant={remove ? "danger" : "primary"} disabled={!canConfirm || busy}>
              {tx(busy ? "Please wait…" : remove ? "Delete permanently" : "Deactivate account")}
            </HoldConfirm>
          )}
        </div>
      </form>
    </ExecutiveDialog>
  );
}
