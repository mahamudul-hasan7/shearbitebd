import assert from "node:assert/strict";
import http from "node:http";
import type net from "node:net";
import { test } from "node:test";
import { computeCertificateDigest, sanitizePdfText } from "../src/lib/certificate";
import {
  buildRouteCacheKey,
  estimateRoadFallback,
  evaluateEtaDeadline,
  fetchRoadRoute,
} from "../src/lib/routing";

test("routing fallback and ETA deadline checks behave deterministically", () => {
  const from = { latitude: 23.7979, longitude: 90.4496 };
  const to = { latitude: 23.7461, longitude: 90.3742 };
  const key = buildRouteCacheKey(from, to, "cycling");
  assert.match(key, /^cycling:23\.7979,90\.4496->23\.7461,90\.3742$/);

  const driving = estimateRoadFallback(from, to, "driving");
  const cycling = estimateRoadFallback(from, to, "cycling");
  assert.equal(driving.source, "estimate");
  assert.ok(driving.distanceKm > 5);
  assert.ok(cycling.durationMin >= driving.durationMin);

  const now = Date.parse("2026-12-19T10:00:00.000Z");
  assert.equal(evaluateEtaDeadline(15, "2026-12-19T10:45:00.000Z", now)?.status, "on_time");
  assert.equal(evaluateEtaDeadline(35, "2026-12-19T10:45:00.000Z", now)?.status, "tight");
  assert.equal(evaluateEtaDeadline(60, "2026-12-19T10:45:00.000Z", now)?.status, "late");
});

test("OSRM routing proxy fetches road geometry and caches repeated requests", async () => {
  let calls = 0;
  const server = http.createServer((_req, res) => {
    calls++;
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        routes: [
          {
            distance: 4250,
            duration: 960,
            geometry: {
              coordinates: [
                [90.4496, 23.7979],
                [90.43, 23.78],
                [90.41, 23.76],
              ],
            },
          },
        ],
      }),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const { port } = server.address() as net.AddressInfo;
  const prevUrl = process.env.OSRM_BASE_URL;
  process.env.OSRM_BASE_URL = `http://127.0.0.1:${port}`;

  try {
    const a = { latitude: 23.7979, longitude: 90.4496 };
    const b = { latitude: 23.76, longitude: 90.41 };
    const first = await fetchRoadRoute(a, b, "driving");
    assert.equal(first.source, "osrm");
    assert.equal(first.distanceKm, 4.25);
    assert.equal(first.durationMin, 16);
    assert.equal(first.path.length, 3);
    assert.equal(first.cached, false);

    const second = await fetchRoadRoute(a, b, "driving");
    assert.equal(second.cached, true);
    assert.equal(calls, 1);
  } finally {
    if (prevUrl === undefined) delete process.env.OSRM_BASE_URL;
    else process.env.OSRM_BASE_URL = prevUrl;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("certificate digest is deterministic and PDF sanitizer strips non-WinAnsi glyphs", () => {
  const d1 = computeCertificateDigest("don-1", "claim-1", 40, "2026-12-19T08:00:00.000Z");
  const d2 = computeCertificateDigest("don-1", "claim-1", 40, "2026-12-19T08:00:00.000Z");
  const d3 = computeCertificateDigest("don-1", "claim-1", 41, "2026-12-19T08:00:00.000Z");
  assert.equal(d1, d2);
  assert.equal(d1.length, 16);
  assert.notEqual(d1, d3);

  assert.equal(sanitizePdfText("UIU Cafeteria বাংলা"), "UIU Cafeteria");
  assert.equal(sanitizePdfText("শুধু বাংলা", "Verified Donor"), "Verified Donor");
});
