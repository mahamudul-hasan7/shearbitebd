"use client";

import { useEffect } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export interface PwaInstallState {
  canInstall: boolean;
  installed: boolean;
  serviceWorkerReady: boolean;
}

type Listener = () => void;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let state: PwaInstallState = {
  canInstall: false,
  installed: false,
  serviceWorkerReady: false,
};
const listeners = new Set<Listener>();

function emit(patch: Partial<PwaInstallState>) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export function getPwaInstallState(): PwaInstallState {
  return state;
}

export function getServerPwaInstallState(): PwaInstallState {
  return { canInstall: false, installed: false, serviceWorkerReady: false };
}

export function subscribePwaInstallState(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function promptPwaInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  if (!deferredPrompt) return "unavailable";
  const evt = deferredPrompt;
  deferredPrompt = null;
  emit({ canInstall: false });
  try {
    await evt.prompt();
    const choice = await evt.userChoice;
    if (choice.outcome === "accepted") emit({ installed: true });
    return choice.outcome;
  } catch {
    return "dismissed";
  }
}

export function PwaRegistrar() {
  useEffect(() => {
    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (window.navigator as { standalone?: boolean }).standalone === true;
    if (standalone) {
      emit({ installed: true, canInstall: false });
    }

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      deferredPrompt = event as BeforeInstallPromptEvent;
      emit({ canInstall: true });
    };

    const onAppInstalled = () => {
      deferredPrompt = null;
      emit({ installed: true, canInstall: false });
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);

    if ("serviceWorker" in navigator && window.isSecureContext) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then(() => emit({ serviceWorkerReady: true }))
        .catch(() => undefined);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  return null;
}
