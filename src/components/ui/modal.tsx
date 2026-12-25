"use client";
import { useUiText } from "@/lib/i18n/use-ui-text";

import { X } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/utils";

export function Modal({
  triggerLabel,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  triggerLabel: string;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  const tx = useUiText();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const sizes = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl" };

  function close() {
    dialogRef.current?.close();
  }

  return (
    <>
      <Button variant="outline" onClick={() => dialogRef.current?.showModal()}>{triggerLabel}</Button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        className={cn("m-auto max-h-[calc(var(--app-dvh)-2rem)] w-[calc(100%-1.5rem)] overflow-y-auto overscroll-contain rounded-panel border border-white/80 bg-white/82 p-0 shadow-dialog backdrop-blur-2xl backdrop:bg-slate-900/35 backdrop:backdrop-blur-md sm:w-[calc(100%-2rem)]", sizes[size])}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/65 p-5 sm:p-6">
          <div>
            <h2 id={titleId} className="text-xl font-black text-ink-900">{title}</h2>
            {description && <p id={descriptionId} className="mt-1 text-sm leading-6 text-muted-600">{description}</p>}
          </div>
          <IconButton autoFocus label={tx("Close dialog")} onClick={close} className="shrink-0"><X className="size-5" /></IconButton>
        </div>
        <div className="p-5 sm:p-6">{children}</div>
        {footer && <div className="flex flex-col-reverse gap-3 border-t border-white/65 p-5 sm:flex-row sm:flex-wrap sm:justify-end sm:p-6 [&>*]:w-full sm:[&>*]:w-auto">{footer}</div>}
      </dialog>
    </>
  );
}
