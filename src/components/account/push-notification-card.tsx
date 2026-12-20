"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Bell, BellOff, BellRing, CheckCircle2, Download, Send, Smartphone } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  getPwaInstallState,
  getServerPwaInstallState,
  promptPwaInstall,
  subscribePwaInstallState,
} from "@/components/pwa/pwa-registrar";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { apiRequest } from "@/services/http";

function base64UrlToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padded = base64Url.padEnd(Math.ceil(base64Url.length / 4) * 4, "=");
  const base64 = padded.replaceAll("-", "+").replaceAll("_", "/");
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

type PushSupportState = "loading" | "unsupported" | "insecure" | "unconfigured" | "denied" | "ready";

export function PushNotificationCard() {
  const tx = useUiText();
  const pwa = useSyncExternalStore(
    subscribePwaInstallState,
    getPwaInstallState,
    getServerPwaInstallState,
  );

  const [support, setSupport] = useState<PushSupportState>("loading");
  const [publicKey, setPublicKey] = useState("");
  const [subscribed, setSubscribed] = useState(false);
  const [deviceCount, setDeviceCount] = useState(0);
  const [busy, setBusy] = useState<"enable" | "disable" | "test" | "install" | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger" | "info"; text: string } | null>(null);

  const syncStatus = useCallback(async () => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setSupport("unsupported");
      return;
    }
    if (!window.isSecureContext) {
      setSupport("insecure");
      return;
    }

    try {
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      const params = existing ? `?endpoint=${encodeURIComponent(existing.endpoint)}` : "";
      const cfg = await apiRequest<{
        enabled: boolean;
        publicKey: string;
        subscriptionCount: number;
        currentEndpointActive: boolean;
      }>(`/api/push/config${params}`, { cache: "no-store" });

      setPublicKey(cfg.publicKey);
      setDeviceCount(cfg.subscriptionCount);
      setSubscribed(Boolean(existing && cfg.currentEndpointActive));

      if (!cfg.enabled || !cfg.publicKey) {
        setSupport("unconfigured");
      } else if (Notification.permission === "denied") {
        setSupport("denied");
      } else {
        setSupport("ready");
      }
    } catch {
      setSupport("unconfigured");
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void syncStatus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [syncStatus]);

  async function enablePush() {
    setBusy("enable");
    setFeedback(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setSupport(permission === "denied" ? "denied" : "ready");
        setFeedback({ tone: "info", text: tx("Browser notification permission was not granted.") });
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      let subscription = await reg.pushManager.getSubscription();
      if (!subscription) {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: base64UrlToUint8Array(publicKey),
        });
      }
      const res = await apiRequest<{ subscribed: boolean; subscriptionCount: number }>("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });
      setSubscribed(res.subscribed);
      setDeviceCount(res.subscriptionCount);
      setFeedback({ tone: "success", text: tx("Push notifications enabled on this device.") });
    } catch (error) {
      setFeedback({ tone: "danger", text: error instanceof Error ? error.message : tx("Could not enable push notifications.") });
    } finally {
      setBusy(null);
    }
  }

  async function disablePush() {
    setBusy("disable");
    setFeedback(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        await apiRequest("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: existing.endpoint }),
        }).catch(() => undefined);
        await existing.unsubscribe().catch(() => undefined);
      }
      await syncStatus();
      setFeedback({ tone: "info", text: tx("Push notifications disabled on this device.") });
    } catch (error) {
      setFeedback({ tone: "danger", text: error instanceof Error ? error.message : tx("Could not disable push notifications.") });
    } finally {
      setBusy(null);
    }
  }

  async function sendTestPush() {
    setBusy("test");
    setFeedback(null);
    try {
      const res = await apiRequest<{ ok: boolean; sent: number; failed: number }>("/api/push/test", {
        method: "POST",
      });
      if (res.sent > 0) {
        setFeedback({ tone: "success", text: tx("Test notification sent to your subscribed device.") });
      } else {
        setFeedback({ tone: "danger", text: tx("No push notification could be delivered. Re-enable on this device.") });
      }
    } catch (error) {
      setFeedback({ tone: "danger", text: error instanceof Error ? error.message : tx("Could not send test notification.") });
    } finally {
      setBusy(null);
    }
  }

  async function handleInstall() {
    setBusy("install");
    setFeedback(null);
    try {
      const outcome = await promptPwaInstall();
      if (outcome === "accepted") {
        setFeedback({ tone: "success", text: tx("ShareBite BD app installed successfully.") });
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card className="border-slate-200/90" data-testid="pwa-push-card">
      <CardHeader
        title={tx("App installation & push alerts")}
        description={tx("Install ShareBite BD as a mobile app and get real-time Web Push alerts even when the browser is closed.")}
      />
      <CardContent className="space-y-4">
        {feedback && <Alert tone={feedback.tone} title={feedback.text} />}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/75 p-4">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                <Smartphone className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink-900">{tx("Install ShareBite BD")}</p>
                <p className="mt-0.5 text-xs text-muted-500">
                  {pwa.installed
                    ? tx("Running as an installed app.")
                    : pwa.canInstall
                      ? tx("Ready to install on this device.")
                      : tx("Use your browser menu → Add to Home Screen or Install app.")}
                </p>
              </div>
            </div>
            {pwa.installed ? (
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="size-3.5" />
                {tx("Installed")}
              </span>
            ) : pwa.canInstall ? (
              <Button
                size="sm"
                leftIcon={<Download className="size-4" />}
                disabled={busy !== null}
                onClick={() => void handleInstall()}
              >
                {tx("Install app")}
              </Button>
            ) : null}
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/75 p-4">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                {subscribed ? <BellRing className="size-4" /> : <Bell className="size-4" />}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink-900">{tx("Web Push notifications")}</p>
                <p className="mt-0.5 text-xs text-muted-500">
                  {support === "loading"
                    ? tx("Checking device support...")
                    : support === "insecure"
                      ? tx("Push alerts require HTTPS or localhost.")
                      : support === "unsupported"
                        ? tx("This browser does not support Web Push notifications.")
                        : support === "unconfigured"
                          ? tx("Server VAPID keys are not configured yet.")
                          : support === "denied"
                            ? tx("Notifications are blocked in your browser site settings.")
                            : subscribed
                              ? tx("Enabled on this device.")
                              : tx("Get instant alerts for claims, pickups, and replies.")}
                </p>
              </div>
            </div>

            {support === "ready" && (
              <div className="flex flex-wrap gap-2">
                {subscribed ? (
                  <>
                    <Button
                      size="sm"
                      leftIcon={<Send className="size-3.5" />}
                      disabled={busy !== null}
                      onClick={() => void sendTestPush()}
                    >
                      {tx("Send test alert")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      leftIcon={<BellOff className="size-3.5" />}
                      disabled={busy !== null}
                      onClick={() => void disablePush()}
                    >
                      {tx("Disable")}
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    leftIcon={<BellRing className="size-3.5" />}
                    disabled={busy !== null}
                    onClick={() => void enablePush()}
                  >
                    {tx("Enable push alerts")}
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>

        {deviceCount > 0 && (
          <p className="text-xs text-muted-500">
            {tx("Active push devices for this account")}: <span className="font-semibold text-ink-900">{deviceCount}</span>
          </p>
        )}
      </CardContent>
    </Card>
  );
}
