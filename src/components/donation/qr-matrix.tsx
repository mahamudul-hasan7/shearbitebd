"use client";
import QRCode from "qrcode";

export function QrMatrix({ value, size = 184, label = "Verification QR code" }: { value: string; size?: number; label?: string }) {
  const matrix = QRCode.create(value, { errorCorrectionLevel: "M" }).modules;
  const cells = matrix.size;
  const path = [...matrix.data].flatMap((filled, index) => filled ? [`M${index % cells},${Math.floor(index / cells)}h1v1h-1z`] : []).join("");
  return (
    <svg role="img" aria-label={label} viewBox={`-4 -4 ${cells + 8} ${cells + 8}`} width={size} height={size}
      shapeRendering="crispEdges" className="mx-auto max-w-full rounded-xl border border-emerald-200 bg-white shadow-xs">
      <rect x={-4} y={-4} width={cells + 8} height={cells + 8} fill="#fff" />
      <path d={path} fill="#022c22" />
    </svg>
  );
}
