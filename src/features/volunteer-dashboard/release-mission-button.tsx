"use client";

import { HoldConfirm } from "@/components/motion/hold-confirm";
import { useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useUiText } from "@/lib/i18n/use-ui-text";

export function ReleaseMissionButton({ title, disabled, onConfirm }: {
  title: string;
  disabled: boolean;
  onConfirm: () => Promise<void>;
}) {
  const tx = useUiText();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const reasonId = useId();
  return (
    <>
      <button type="button" aria-haspopup="dialog" disabled={disabled}
        className="min-h-11 cursor-pointer rounded-xl px-3 text-xs font-semibold text-rose-800 hover:bg-rose-50 disabled:opacity-50"
        onClick={() => dialog.current?.showModal()}>
        {tx("Release mission")}
      </button>
      <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={reasonId}
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl bg-white p-5 text-left text-slate-900 shadow-xl backdrop:bg-slate-950/45 backdrop:backdrop-blur-sm">
        <h2 id={titleId} className="text-lg font-bold">{tx("Release this mission?")}</h2>
        <div id={reasonId} className="my-4 space-y-1 text-sm text-slate-700">
          <p className="font-semibold [overflow-wrap:anywhere]">{title}</p>
          <p>{tx("Another rider will be able to accept this mission. You will no longer be assigned to it.")}</p>
        </div>
        <div className="grid gap-2">
          <Button type="button" variant="outline" onClick={() => dialog.current?.close()}>{tx("Keep mission")}</Button>
          <HoldConfirm type="button" variant="danger" disabled={disabled} onClick={() => {
            dialog.current?.close();
            void onConfirm();
          }}>{tx("Confirm release")}</HoldConfirm>
        </div>
      </dialog>
    </>
  );
}
