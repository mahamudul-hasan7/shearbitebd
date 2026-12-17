"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useUiText } from "@/lib/i18n/use-ui-text";
import type { RegistrationRole } from "@/features/auth/types";

const POPUP_MESSAGE_TYPE = "sharebite:google-oauth";
const POPUP_CHANNEL_NAME = "sharebite-google-oauth";
const POPUP_STORAGE_KEY = "sharebite_google_oauth_result";

function isSafeRelativePath(path: unknown): path is string {
  return typeof path === "string" && path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\");
}

function GoogleGlyph() {
  return (
    <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.04 21.14 7.19 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.03 14.02A7.19 7.19 0 0 1 4.65 12c0-.7.12-1.39.38-2.02V6.84H1.03A11.98 11.98 0 0 0 0 12c0 1.93.46 3.76 1.03 5.16l4-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.85c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.19 0 3.04 2.86 1.03 6.84l4 3.14C6.01 7.04 8.76 4.85 12 4.85Z"
      />
    </svg>
  );
}

export function GoogleAuthButton({
  mode,
  role,
  nextPath,
  googleEnabled,
}: {
  mode: "login" | "register";
  role?: RegistrationRole;
  nextPath?: string;
  googleEnabled?: boolean;
}) {
  const tx = useUiText();
  const [setupNotice, setSetupNotice] = useState(false);
  const [waitingPopup, setWaitingPopup] = useState(false);
  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  const label = mode === "register" ? "Register with Google" : "Continue with Google";

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    setWaitingPopup(false);
  }, []);

  const handlePopupPayload = useCallback(
    (payload: unknown) => {
      if (finishedRef.current || !payload || typeof payload !== "object") return;
      const msg = payload as { type?: unknown; redirectTo?: unknown; ts?: unknown };
      if (msg.type !== POPUP_MESSAGE_TYPE || !isSafeRelativePath(msg.redirectTo)) return;
      if (typeof msg.ts === "number" && Date.now() - msg.ts > 120_000) return;
      finishedRef.current = true;
      stopPolling();
      try {
        localStorage.removeItem(POPUP_STORAGE_KEY);
      } catch {
        // Ignore storage cleanup errors.
      }
      try {
        popupRef.current?.close();
      } catch {
        // Ignore cross-origin close restrictions.
      }
      window.location.assign(msg.redirectTo);
    },
    [stopPolling],
  );

  // Keep postMessage / BroadcastChannel / storage listeners active even if Google COOP severs window.opener.
  useEffect(() => {
    if (googleEnabled === false) return;

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      handlePopupPayload(event.data);
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key !== POPUP_STORAGE_KEY || !event.newValue) return;
      try {
        handlePopupPayload(JSON.parse(event.newValue));
      } catch {
        // Ignore malformed payloads.
      }
    };

    let channel: BroadcastChannel | null = null;
    if ("BroadcastChannel" in window) {
      channel = new BroadcastChannel(POPUP_CHANNEL_NAME);
      channel.onmessage = (event) => handlePopupPayload(event.data);
    }

    window.addEventListener("message", onMessage);
    window.addEventListener("storage", onStorage);
    return () => {
      stopPolling();
      window.removeEventListener("message", onMessage);
      window.removeEventListener("storage", onStorage);
      channel?.close();
    };
  }, [googleEnabled, handlePopupPayload, stopPolling]);

  function buildAuthPath(usePopup: boolean) {
    const params = new URLSearchParams({ mode });
    if (role) params.set("role", role);
    if (nextPath) params.set("next", nextPath);
    if (usePopup) params.set("popup", "1");
    return `/api/auth/google/start?${params}`;
  }

  function handleClick() {
    if (googleEnabled === false) {
      setSetupNotice((prev) => !prev);
      return;
    }

    stopPolling();
    finishedRef.current = false;
    try {
      localStorage.removeItem(POPUP_STORAGE_KEY);
    } catch {
      // Ignore storage access errors.
    }

    const width = 500;
    const height = 640;
    const left = Math.max(0, Math.round((window.screenX || 0) + ((window.outerWidth || window.innerWidth) - width) / 2));
    const top = Math.max(0, Math.round((window.screenY || 0) + ((window.outerHeight || window.innerHeight) - height) / 2));
    const features = `popup=yes,width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`;

    const popup = window.open(buildAuthPath(true), "sharebite_google_oauth", features);
    if (!popup || popup.closed || typeof popup.closed === "undefined") {
      window.location.assign(buildAuthPath(false));
      return;
    }

    popupRef.current = popup;
    setWaitingPopup(true);

    pollTimerRef.current = window.setInterval(() => {
      try {
        const stored = localStorage.getItem(POPUP_STORAGE_KEY);
        if (stored) {
          handlePopupPayload(JSON.parse(stored));
          return;
        }
      } catch {
        // Ignore storage read errors.
      }
      if (popup.closed && !finishedRef.current) {
        stopPolling();
      }
    }, 350);
  }

  function focusPopup() {
    try {
      popupRef.current?.focus();
    } catch {
      // Ignore focus errors if closed.
    }
  }

  function switchToFullTab() {
    const popup = popupRef.current;
    stopPolling();
    try {
      popup?.close();
    } catch {
      // Ignore close errors.
    }
    window.location.assign(buildAuthPath(false));
  }

  return (
    <div className="grid gap-2.5">
      <Button
        type="button"
        variant="outline"
        size="lg"
        fullWidth
        onClick={handleClick}
        leftIcon={<GoogleGlyph />}
        className="rounded-2xl border-slate-200 bg-white/95 text-slate-800 hover:bg-emerald-50/70"
        data-testid={`google-${mode}-button`}
      >
        {tx(label)}
      </Button>
      {waitingPopup && (
        <div
          className="rounded-2xl border border-emerald-200/80 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-950"
          role="status"
          data-testid="google-popup-status"
        >
          <p className="font-medium">{tx("Completing Google sign-in in the popup window...")}</p>
          <div className="mt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={focusPopup}
              className="font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
            >
              {tx("Bring popup forward")}
            </button>
            <button
              type="button"
              onClick={switchToFullTab}
              className="font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900"
            >
              {tx("Continue in this tab instead")}
            </button>
          </div>
        </div>
      )}
      {setupNotice && (
        <Alert
          tone="info"
          title={tx("Google Sign-In is not configured yet")}
          description={tx(
            "Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.local with redirect URI /api/auth/google/callback to enable Google Sign-In.",
          )}
        />
      )}
    </div>
  );
}
