"use client";

import { useEffect, useId, useRef } from "react";
import { ArrowDown, PlayCircle, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";

const videoSrc = "/media/sharebite-walkthrough.mp4";

export function HeroVideoModal({
  open,
  onClose,
  stepsHref = "#how-it-works",
}: {
  open: boolean;
  onClose: () => void;
  stepsHref?: string;
}) {
  const tx = useUiText();
  const { language } = useLanguage();
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!open || !dialogRef.current) return;
    const dialog = dialogRef.current;
    const opener = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";

    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-testid="hero-video-modal"
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1.5rem)] max-w-4xl overflow-y-auto overscroll-contain rounded-3xl border border-white/20 bg-[#052920] p-3 text-white shadow-2xl backdrop:bg-[#021c15]/80 backdrop:backdrop-blur-md sm:p-4"
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-emerald-500/20 text-emerald-300" aria-hidden="true">
            <PlayCircle className="size-4" />
          </span>
          <h2 id={titleId} className="font-heading text-sm font-bold leading-snug sm:text-base">
            {tx("How ShareBite Works · Demo Video")}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          autoFocus
          aria-label={tx("Close video")}
          data-testid="close-hero-video"
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-white/15 bg-white/10 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <video
        className="block aspect-video max-h-[62dvh] w-full rounded-xl bg-black object-contain"
        data-testid="rescue-walkthrough-video"
        aria-label={tx("ShareBite BD workflow video")}
        controls
        playsInline
        autoPlay
        muted
        preload="none"
        poster="/media/sharebite-walkthrough.webp"
      >
        <source src={videoSrc} type="video/mp4" />
        <track kind="captions" src="/media/sharebite-walkthrough.bn.vtt" srcLang="bn" label="বাংলা" default={language === "bn"} />
        <track kind="captions" src="/media/sharebite-walkthrough.en.vtt" srcLang="en" label="English" default={language === "en"} />
        <a href={videoSrc} className="underline">{tx("Open walkthrough video")}</a>
      </video>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 text-xs text-emerald-100/85">
        <span>{tx("Screen recording with demo data")}</span>
        <a
          href={stepsHref}
          onClick={onClose}
          className="inline-flex min-h-11 items-center gap-1.5 font-semibold hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-300"
        >
          {tx("View written steps")}
          <ArrowDown size={15} aria-hidden="true" />
        </a>
      </div>
    </dialog>
  );
}
