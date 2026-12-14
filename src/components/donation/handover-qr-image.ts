import { parseHandoverQr, type HandoverQrKind } from "@/lib/handover-qr";

export const handoverQrImageTypes = "image/png,image/jpeg,image/webp";
export const handoverQrCameraTypes = "image/*";

export type HandoverQrRead = { payload: string } | { error: string };

type NativeQrDetection = { rawValue?: string };
type NativeBarcodeDetector = { detect(source: ImageBitmapSource): Promise<NativeQrDetection[]> };
type NativeBarcodeDetectorCtor = {
  new (options: { formats: string[] }): NativeBarcodeDetector;
  getSupportedFormats?: () => Promise<string[]>;
};
type JsQrDecode = typeof import("jsqr").default;

let cachedDetectorPromise: Promise<NativeBarcodeDetector | null> | undefined;

export function getNativeQrDetector(): Promise<NativeBarcodeDetector | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (cachedDetectorPromise) return cachedDetectorPromise;
  cachedDetectorPromise = (async () => {
    const ctor = (globalThis as { BarcodeDetector?: NativeBarcodeDetectorCtor }).BarcodeDetector;
    if (!ctor) return null;
    try {
      if (typeof ctor.getSupportedFormats === "function") {
        const formats = await ctor.getSupportedFormats();
        if (!formats.includes("qr_code")) return null;
      }
      return new ctor({ formats: ["qr_code"] });
    } catch {
      return null;
    }
  })();
  return cachedDetectorPromise;
}

export async function detectWithNativeDetector(
  detector: NativeBarcodeDetector | null,
  source: ImageBitmapSource,
): Promise<string | null> {
  if (!detector) return null;
  try {
    const hits = await detector.detect(source);
    return hits.find((hit) => hit.rawValue)?.rawValue ?? null;
  } catch {
    return null;
  }
}

function stretchContrast(data: Uint8ClampedArray) {
  let min = 255;
  let max = 0;
  for (let i = 0; i < data.length; i += 4) {
    const luma = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    if (luma < min) min = luma;
    if (luma > max) max = luma;
  }
  const span = max - min;
  if (span < 20 || (min < 25 && max > 230)) return false;
  const scale = 255 / span;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.min(255, Math.max(0, Math.round((data[i] - min) * scale)));
    data[i + 1] = Math.min(255, Math.max(0, Math.round((data[i + 1] - min) * scale)));
    data[i + 2] = Math.min(255, Math.max(0, Math.round((data[i + 2] - min) * scale)));
  }
  return true;
}

export function decodeCanvasRegion(
  decode: JsQrDecode,
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  maxSide: number,
  enhanceContrast = false,
): string | null {
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  context.drawImage(source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const fast = decode(pixels.data, pixels.width, pixels.height, { inversionAttempts: "dontInvert" });
  if (fast) return fast.data;
  if (enhanceContrast && stretchContrast(pixels.data)) {
    const stretched = decode(pixels.data, pixels.width, pixels.height, { inversionAttempts: "attemptBoth" });
    return stretched ? stretched.data : null;
  }
  const fallback = decode(pixels.data, pixels.width, pixels.height, { inversionAttempts: "invertFirst" });
  return fallback ? fallback.data : null;
}

export function canScanHandoverQr() {
  return typeof window !== "undefined" && window.isSecureContext &&
    typeof navigator.mediaDevices?.getUserMedia === "function";
}

export function readHandoverQr(raw: string, claimId: string, kind: HandoverQrKind): HandoverQrRead {
  const proof = parseHandoverQr(raw);
  if (!proof) return { error: "Use a valid ShareBite handover QR." };
  if (proof.claimId !== claimId || proof.kind !== kind) {
    return { error: "This QR belongs to another mission or handover stage." };
  }
  return { payload: raw.trim() };
}

export async function readHandoverQrImage(
  file: File,
  claimId: string,
  kind: HandoverQrKind,
  options: { allowCameraCapture?: boolean } = {},
): Promise<HandoverQrRead> {
  const validMime = options.allowCameraCapture
    ? file.type === "" || file.type.startsWith("image/")
    : handoverQrImageTypes.split(",").includes(file.type);
  const maxBytes = (options.allowCameraCapture ? 15 : 5) * 1024 * 1024;
  if (!validMime || file.size > maxBytes) {
    return {
      error: options.allowCameraCapture
        ? "Take a clear photo of the QR code under 15 MB."
        : "Choose a PNG, JPG or WebP QR image under 5 MB.",
    };
  }

  const url = URL.createObjectURL(file);
  try {
    const [decode, detector] = await Promise.all([
      import("jsqr").then((mod) => mod.default),
      getNativeQrDetector(),
    ]);
    const image = new Image();
    image.src = url;
    await image.decode();

    const nativeRaw = await detectWithNativeDetector(detector, image);
    if (nativeRaw) return readHandoverQr(nativeRaw, claimId, kind);

    const w = image.naturalWidth;
    const h = image.naturalHeight;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Canvas unavailable");

    // Pass 1: Full image up to 1200px (fast for direct QR downloads)
    const fullRaw = decodeCanvasRegion(decode, canvas, context, image, 0, 0, w, h, 1200, true);
    if (fullRaw) return readHandoverQr(fullRaw, claimId, kind);

    // Pass 2: Center 65% ROI crop up to 1600px (recovers camera snaps of screens)
    const cw = Math.round(w * 0.65);
    const ch = Math.round(h * 0.65);
    const cropRaw = decodeCanvasRegion(
      decode,
      canvas,
      context,
      image,
      Math.round((w - cw) / 2),
      Math.round((h - ch) / 2),
      cw,
      ch,
      1600,
      true,
    );
    return cropRaw
      ? readHandoverQr(cropRaw, claimId, kind)
      : { error: "No readable QR found. Choose a clear QR image or use the six-digit code." };
  } catch {
    return { error: "This image could not be read. Try another QR image." };
  } finally {
    URL.revokeObjectURL(url);
  }
}
