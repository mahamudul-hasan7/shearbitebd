"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";
import { HoldConfirm } from "./hold-confirm";

// Keep the original compact trigger. The deliberate step belongs inside the dialog.
export function ConfirmAction({
  label, description, disabled, onConfirm, children,
}: {
  label: string;
  description: ReactNode;
  disabled?: boolean;
  onConfirm: () => void;
  children: (open: () => void) => ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const id = useId();
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);
  const bn = useLanguage().language === "bn";
  return (
    <>
      {children(() => setOpen(true))}
      {open && <dialog
        onClose={() => setOpen(false)}
        ref={dialog}
        aria-labelledby={id}
        aria-describedby={id + "-detail"}
        className="m-auto w-[min(26rem,90vw)] rounded-3xl border border-emerald-100 bg-white p-5 text-ink-900 shadow-dialog backdrop:bg-slate-950/40"
      >
        <h2 id={id} className="text-lg font-bold">{label}</h2>
        <p id={id + "-detail"} className="my-4 break-words text-sm text-slate-600">
          {description}
        </p>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button variant="outline" onClick={() => dialog.current?.close()}>
            {bn ? "ফিরে যান" : "Go back"}
          </Button>
          <HoldConfirm
            variant="danger"
            disabled={disabled}
            onClick={() => {
              dialog.current?.close();
              onConfirm();
            }}
          >
            {label}
          </HoldConfirm>
        </div>
      </dialog>}
    </>
  );
}
