import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import jsQR from "jsqr";
import { QrMatrix } from "../src/components/donation/qr-matrix";
import { handoverQrPayload, parseHandoverQr } from "../src/lib/handover-qr";

test("handover payload parses only the exact versioned mission/stage credential", () => {
  const proof = { claimId: "claim-123456", kind: "PICKUP" as const, token: randomBytes(32).toString("base64url") };
  const payload = handoverQrPayload(proof);
  assert.deepEqual(parseHandoverQr(payload), proof);
  for (const raw of ["123456", "arbitrary 123456 text", "sharebite://handover/claim/PICKUP/123456", payload + "?extra=1", payload + "/extra", payload.replace("PICKUP", "OTHER"), payload.replace("v1", "v2"), payload.replace(proof.token, "short"), "https://example.invalid/123456", "x".repeat(400)]) assert.equal(parseHandoverQr(raw), null);
});

test("rendered SVG is a real QR that an independent decoder can read", async () => {
  for (const kind of ["PICKUP", "DELIVERY"] as const) {
    const payload = handoverQrPayload({ claimId: "claim-123456", kind, token: randomBytes(32).toString("base64url") });
    const svg = renderToStaticMarkup(createElement(QrMatrix, { value: payload }));
    const { data, info } = await sharp(Buffer.from(svg)).resize(736, 736).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data, payload);
  }
});
