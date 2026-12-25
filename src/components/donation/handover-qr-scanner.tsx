"use client";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Camera, ImageUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePortalOverlayFocus } from "@/components/layout/portal-frame";
import { useUiText } from "@/lib/i18n/use-ui-text";
import type { HandoverQrKind } from "@/lib/handover-qr";
import {
  canScanHandoverQr,
  decodeCanvasRegion,
  detectWithNativeDetector,
  getNativeQrDetector,
  handoverQrCameraTypes,
  handoverQrImageTypes,
  readHandoverQr,
  readHandoverQrImage,
  type HandoverQrRead,
} from "./handover-qr-image";
import styles from "./handover-qr-scanner.module.css";

export function HandoverQrScanner({ claimId, kind, onScan, onUseOtp, onClose }: {
  claimId: string; kind: HandoverQrKind; onScan: (payload: string) => void; onUseOtp: () => void; onClose: () => void;
}) {
  usePortalOverlayFocus(true);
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
    const previousOverflow = document.documentElement.style.overflow;
    current?.showModal();
    document.documentElement.style.overflow = "hidden";
    return () => {
      mounted.current = false;
      if (current?.open) current.close();
      document.documentElement.style.overflow = previousOverflow;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    let cancelled = false, stream: MediaStream | undefined, timer: ReturnType<typeof setTimeout> | undefined;
    let frameCount = 0;
    async function start() {
      if (!cameraAvailable) {
        setCameraStatus("Camera needs HTTPS or localhost. Upload a QR image or use the six-digit code.");
        return;
      }
      try {
        const [decode, detector] = await Promise.all([
          import("jsqr").then(mod => mod.default),
          getNativeQrDetector(),
        ]);
        if (cancelled) return;
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) { stream.getTracks().forEach(track => track.stop()); return; }
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.applyConstraints === "function") {
          void videoTrack.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] }).catch(() => {});
        }
        const element = video.current;
        if (!element) return;
        element.srcObject = stream;
        await element.play();
        if (cancelled) return;
        setCameraStatus("Point the camera at the donor or NGO handover QR.");
        const canvas = document.createElement("canvas"), context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) throw new Error("Canvas unavailable");

        const scanFrame = async () => {
          if (cancelled || accepted.current) return;
          if (document.visibilityState === "visible" && element.readyState >= 2 && element.videoWidth > 0) {
            const nativeRaw = await detectWithNativeDetector(detector, element);
            if (nativeRaw) {
              accept(readHandoverQr(nativeRaw, claimId, kind));
            }
            if (!accepted.current) {
              const vw = element.videoWidth;
              const vh = element.videoHeight;
              frameCount++;
              // Alternate full-frame scan (720px) and center ROI crop (65%) for fast detection of distant or off-scale QRs
              const raw = frameCount % 2 === 1
                ? decodeCanvasRegion(decode, canvas, context, element, 0, 0, vw, vh, 720, false)
                : decodeCanvasRegion(decode, canvas, context, element, Math.round(vw * 0.175), Math.round(vh * 0.175), Math.round(vw * 0.65), Math.round(vh * 0.65), 720, true);
              if (raw) {
                accept(readHandoverQr(raw, claimId, kind));
              }
            }
          }
          if (!cancelled && !accepted.current) {
            timer = setTimeout(() => void scanFrame(), 85);
          }
        };
        timer = setTimeout(() => void scanFrame(), 60);
      } catch {
        stream?.getTracks().forEach(track => track.stop());
        if (!cancelled) {
          setCameraFailed(true);
          setCameraStatus("Camera unavailable. Allow camera access, upload a QR image or use the six-digit code.");
        }
      }
    }
    void start();
    return () => { cancelled = true; if (timer) clearTimeout(timer); stream?.getTracks().forEach(track => track.stop()); };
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
