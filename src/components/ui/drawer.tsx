"use client";
import { anchorMenu } from "@/components/motion/menu-origin";
import { useUiText } from "@/lib/i18n/use-ui-text";

import { X } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";

export function Drawer({
  triggerLabel,
  title,
  description,
  children,
}: {
  triggerLabel: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const tx = useUiText();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  function close() {
    dialogRef.current?.close();
  }

  return (
    <>
      <Button variant="outline" onClick={(event) => {
        dialogRef.current?.showModal();
        anchorMenu(event.currentTarget, dialogRef.current);
      }}>{triggerLabel}</Button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        className="origin-dialog ml-auto mr-0 h-full max-h-none w-[min(100%,28rem)] overscroll-contain border-0 border-l border-line bg-white p-0 shadow-dialog"
      >
        <div className="flex min-h-full flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-line p-4 pt-[max(1rem,env(safe-area-inset-top))] sm:p-5">
            <div>
              <h2 id={titleId} className="text-xl font-black text-ink-900">{title}</h2>
              {description && <p id={descriptionId} className="mt-1 text-sm leading-6 text-muted-600">{description}</p>}
            </div>
            <IconButton autoFocus label={tx("Close drawer")} onClick={close}><X className="size-5" /></IconButton>
          </div>
          <div className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
          <div className="safe-bottom border-t border-line p-4 sm:p-5"><Button fullWidth onClick={close}>{tx("Done")}</Button></div>
        </div>
      </dialog>
    </>
  );
}
