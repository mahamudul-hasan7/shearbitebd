"use client";

import { useId, useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { useUiText } from "@/lib/i18n/use-ui-text";

export function HowItWorksVideo({ trigger, onClose }: { trigger: HTMLButtonElement; onClose: () => void }) {
  const tx = useUiText();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current!;
    const previousOverflow = document.documentElement.style.overflow;
    element.showModal();
    document.documentElement.style.overflow = "hidden";
    return () => {
      element.close();
      document.documentElement.style.overflow = previousOverflow;
      trigger.focus({ preventScroll: true });
    };
  }, [trigger]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className="fixed inset-0 m-auto w-[calc(100%-1.5rem)] max-w-4xl overflow-hidden rounded-2xl border-0 bg-white p-0 text-ink-900 shadow-dialog"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-2">
        <h2 id={titleId} className="text-lg font-bold">{tx("How ShareBite BD works")}</h2>
        <IconButton label={tx("Close video")} onClick={onClose} className="size-11 shrink-0"><X size={20} /></IconButton>
      </div>
      <iframe
        title={tx("How ShareBite BD works")}
        src="https://www.youtube-nocookie.com/embed/ZFzDSvDN3pY?si=jpPmyQaEypZBJkGr&autoplay=1&playsinline=1"
        referrerPolicy="strict-origin-when-cross-origin"
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        allowFullScreen
        className="block aspect-video max-h-[calc(var(--app-dvh)-5.5rem)] w-full border-0 bg-black"
      />
    </dialog>
  );
}
