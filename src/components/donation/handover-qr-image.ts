import { parseHandoverQr, type HandoverQrKind } from "@/lib/handover-qr";

export const handoverQrImageTypes = "image/png,image/jpeg,image/webp";
export const handoverQrCameraTypes = "image/*";

export type HandoverQrRead = { payload: string } | { error: string };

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
    const decode = (await import("jsqr")).default;
    const image = new Image();
    image.src = url;
    await image.decode();

    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Canvas unavailable");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const found = decode(pixels.data, pixels.width, pixels.height, { inversionAttempts: "attemptBoth" });
    return found
      ? readHandoverQr(found.data, claimId, kind)
      : { error: "No readable QR found. Choose a clear QR image or use the six-digit code." };
  } catch {
    return { error: "This image could not be read. Try another QR image." };
  } finally {
    URL.revokeObjectURL(url);
  }
}
