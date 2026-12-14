"use client";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Camera, ImageUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUiText } from "@/lib/i18n/use-ui-text";
import type { HandoverQrKind } from "@/lib/handover-qr";
import { canScanHandoverQr, handoverQrCameraTypes, handoverQrImageTypes, readHandoverQr, readHandoverQrImage, type HandoverQrRead } from "./handover-qr-image";
import styles from "./handover-qr-scanner.module.css";

export function HandoverQrScanner({ claimId, kind, onScan, onUseOtp, onClose }: {
  claimId: string; kind: HandoverQrKind; onScan: (payload: string) => void; onUseOtp: () => void; onClose: () => void;
}) {
  const tx = useUiText();
  const dialog = useRef<HTMLDialogElement>(null), video = useRef<HTMLVideoElement>(null);
  const mounted = useRef(true), accepted = useRef(false);
  const [payload, setPayload] = useState(""), [error, setError] = useState("");
  const [cameraStatus, setCameraStatus] = useState("Starting camera…"), [reading, setReading] = useState(false);
  const [cameraFailed, setCameraFailed] = useState(false);
  const cameraAvailable = canScanHandoverQr();
  const accept = useCallback((result: HandoverQrRead) => {
    if (!mounted.current || accepted.current) return;
    if ("error" in result) { setError(result.error); return; }
    accepted.current = true;
    onScan(result.payload);
  }, [onScan]);

  useEffect(() => {
    mounted.current = true;
    const current = dialog.current, opener = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    current?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      mounted.current = false;
      if (current?.open) current.close();
      document.body.style.overflow = previousOverflow;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    let cancelled = false, stream: MediaStream | undefined, timer: ReturnType<typeof setInterval> | undefined;
    async function start() {
      if (!cameraAvailable) {
        setCameraStatus("Camera needs HTTPS or localhost. Upload a QR image or use the six-digit code.");
        return;
      }
      try {
        const decode = (await import("jsqr")).default;
        if (cancelled) return;
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (cancelled) { stream.getTracks().forEach(track => track.stop()); return; }
        const element = video.current;
        if (!element) return;
        element.srcObject = stream;
        await element.play();
        if (cancelled) return;
        setCameraStatus("Point the camera at the donor or NGO handover QR.");
        const canvas = document.createElement("canvas"), context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) throw new Error("Canvas unavailable");
        timer = setInterval(() => {
          if (cancelled || accepted.current || document.visibilityState !== "visible" || element.readyState < 2) return;
          const scale = Math.min(1, 960 / element.videoWidth);
          canvas.width = Math.max(1, Math.round(element.videoWidth * scale));
          canvas.height = Math.max(1, Math.round(element.videoHeight * scale));
          context.drawImage(element, 0, 0, canvas.width, canvas.height);
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
          const found = decode(pixels.data, pixels.width, pixels.height, { inversionAttempts: "attemptBoth" });
          if (found) accept(readHandoverQr(found.data, claimId, kind));
        }, 350);
      } catch {
        stream?.getTracks().forEach(track => track.stop());
        if (!cancelled) {
          setCameraFailed(true);
          setCameraStatus("Camera unavailable. Allow camera access, upload a QR image or use the six-digit code.");
        }
      }
    }
    void start();
    return () => { cancelled = true; if (timer) clearInterval(timer); stream?.getTracks().forEach(track => track.stop()); };
  }, [accept, cameraAvailable, claimId, kind]);

  async function readImage(event: ChangeEvent<HTMLInputElement>, allowCameraCapture = false) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setReading(true);
    const result = await readHandoverQrImage(file, claimId, kind, { allowCameraCapture });
    if (!mounted.current) return;
    setReading(false);
    accept(result);
  }
  function submit(event: FormEvent) { event.preventDefault(); accept(readHandoverQr(payload, claimId, kind)); }
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="qr-scanner-title" onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className={styles.header}>
      <h2 id="qr-scanner-title"><Camera size={20} aria-hidden="true" />{tx("Scan handover QR code")}</h2>
      <button type="button" className={styles.close} aria-label={tx("Close scanner")} onClick={onClose} autoFocus><X size={20} /></button>
    </div>
    <div className={styles.body}>
      <p>{tx(kind === "PICKUP" ? "Scan the donor QR for this pickup." : "Scan the NGO QR for this delivery.")}</p>
      {cameraAvailable && !cameraFailed && <div className={styles.camera}><video ref={video} autoPlay playsInline muted aria-label={tx("Live QR camera")} /></div>}
      <p role="status">{tx(cameraStatus)}</p>
      {(!cameraAvailable || cameraFailed) && (
        <label className={styles.cameraCapture}>
          <Camera size={18} aria-hidden="true" />
          <span>{tx(reading ? "Reading QR image…" : "Open phone camera")}</span>
          <input
            type="file"
            accept={handoverQrCameraTypes}
            capture="environment"
            aria-label={tx("Open phone camera")}
            disabled={reading}
            onChange={event => void readImage(event, true)}
          />
        </label>
      )}
      <label className={styles.upload}><ImageUp size={18} aria-hidden="true" />{tx(reading ? "Reading QR image…" : "Choose QR image")}
        <input type="file" accept={handoverQrImageTypes} aria-label={tx("Choose QR image")} disabled={reading} onChange={event => void readImage(event)} />
      </label>
      <Button variant="outline" onClick={onUseOtp}>{tx("Use six-digit code instead")}</Button>
      <form onSubmit={submit} className={styles.form}>
        <Input label={tx("Paste ShareBite QR text")} value={payload} maxLength={260} onChange={event => { setPayload(event.target.value); setError(""); }} autoComplete="off" spellCheck={false} />
        <Button type="submit" disabled={!payload.trim()}>{tx("Use this QR")}</Button>
      </form>
      {error && <p role="alert" className={styles.error}>{tx(error)}</p>}
      <p>{tx("Scanning only selects the QR. Confirm the handover on the mission screen.")}</p>
    </div>
  </dialog>;
}
