import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { PrismaClient } from "@prisma/client";
import { loadDatabaseEnv } from "../scripts/database-env.mjs";
import { prepareShowcase } from "../scripts/showcase-data";
import { DEMO_EMAILS } from "../src/lib/demo-data";

test("normal startup populates Quick demo accounts without resetting progress or account restrictions", { timeout: 60_000 }, async () => {
  loadDatabaseEnv();
  const source = new URL(process.env.DATABASE_URL!);
  const schema = `demo_startup_${randomUUID().replaceAll("-", "")}`;
  const admin = new PrismaClient({ datasources: { db: { url: source.href } } });
  const url = new URL(source); url.searchParams.set("schema", schema);
  const db = new PrismaClient({ datasources: { db: { url: url.href } } });
  const run = (script: string, args: string[] = []) => execFileSync(process.execPath, [script, ...args], {
    env: { ...process.env, DATABASE_URL: url.href }, encoding: "utf8", stdio: "pipe", timeout: 20_000,
  });
  const launch = () => run("scripts/ensure-database.mjs");
  try {
    await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    run("node_modules/prisma/build/index.js", ["migrate", "deploy"]);
    const ordinary = await db.user.create({ data: { email: "ordinary@example.invalid", displayName: "Keep this account", role: "DONOR", donorProfile: { create: { verificationStatus: "PENDING" } } }, include: { donorProfile: true } });
    assert.match(launch(), /7 posts created/);
    assert.equal(await db.user.count(), 4);
    assert.equal(await db.donation.count(), 7);
    assert.equal(await db.foodRequest.count(), 3);
    assert.equal(await db.distributionRecord.count(), 4);
    const dispatch = await db.claim.findUniqueOrThrow({ where: { id: "clm_don_showcase_dispatch_1" } });
    assert.equal(dispatch.status, "RESERVED");
    assert.equal(dispatch.volunteerProfileId, null);
    assert.match(launch(), /0 posts created/);
    assert.equal(await db.donation.count(), 7);
    assert.deepEqual(await db.user.findUnique({ where: { id: ordinary.id }, include: { donorProfile: true } }), ordinary);

    // Reopening an unused demo after a few days still provides current examples.
    const past = new Date(Date.now() - 86_400_000);
    await db.donation.updateMany({ where: { status: { in: ["AVAILABLE", "ASSIGNED", "RESERVED"] } }, data: { safePickupDeadline: past, windowEnd: past, status: "EXPIRED" } });
    await db.claim.updateMany({ where: { status: { in: ["ASSIGNED", "RESERVED"] } }, data: { status: "EXPIRED" } });
    await db.foodRequest.updateMany({ data: { neededBy: past, status: "EXPIRED" } });
    assert.match(launch(), /3 unused posts refreshed/);
    assert.equal(await db.donation.count({ where: { safePickupDeadline: { gt: new Date() } } }), 3);
    assert.equal(await db.foodRequest.count({ where: { status: "FINDING_MATCH", neededBy: { gt: new Date() } } }), 3);

    // Issued handover codes, route progress, and cancelled examples are preserved.
    const donor = await db.user.findUniqueOrThrow({ where: { email: DEMO_EMAILS[0] } });
    await db.handoverChallenge.create({ data: { claimId: "clm_showcase_active_1", kind: "PICKUP", issuedByUserId: donor.id, codeHash: "test-only", expiresAt: past } });
    await db.donation.updateMany({ where: { id: { in: ["don_showcase_active_1", "don_showcase_dispatch_1"] } }, data: { safePickupDeadline: past, windowEnd: past } });
    await db.claim.update({ where: { id: dispatch.id }, data: { routeStage: "en_route_pickup" } });
    await db.donation.update({ where: { id: "don_showcase_avail_1" }, data: { status: "CANCELLED", safePickupDeadline: past, windowEnd: past } });
    assert.match(launch(), /0 unused posts refreshed/);
    assert.equal((await db.donation.findUniqueOrThrow({ where: { id: "don_showcase_avail_1" } })).status, "CANCELLED");
    assert.equal((await db.donation.findUniqueOrThrow({ where: { id: "don_showcase_active_1" } })).safePickupDeadline.getTime(), past.getTime());
    assert.equal((await db.claim.findUniqueOrThrow({ where: { id: dispatch.id } })).routeStage, "en_route_pickup");

    // An assigned dispatch must not cause an expired earlier mission to reopen.
    const rider = await db.user.findUniqueOrThrow({ where: { email: DEMO_EMAILS[2] }, include: { volunteerProfile: true } });
    await db.handoverChallenge.deleteMany();
    await db.claim.update({ where: { id: "clm_showcase_active_1" }, data: { status: "EXPIRED" } });
    await db.donation.update({ where: { id: "don_showcase_active_1" }, data: { status: "EXPIRED" } });
    await db.claim.update({ where: { id: dispatch.id }, data: { volunteerProfileId: rider.volunteerProfile!.id, status: "ASSIGNED" } });
    assert.equal((await prepareShowcase(db, { refreshExpired: true })).refreshed, 0);
    assert.equal((await db.claim.findUniqueOrThrow({ where: { id: "clm_showcase_active_1" } })).status, "EXPIRED");
    // Missing default sample also stays absent while the rider has another job.
    await db.donation.delete({ where: { id: "don_showcase_active_1" } });
    assert.equal((await prepareShowcase(db, { refreshExpired: true })).created, 0);
    assert.equal(await db.donation.count(), 6);

    // Admin restrictions remain authoritative; optional samples do not block startup.
    await db.user.update({ where: { id: rider.id }, data: { isActive: false } });
    launch();
    assert.equal((await db.user.findUniqueOrThrow({ where: { id: rider.id } })).isActive, false);
    assert.equal(await db.donation.count(), 6);
    await db.user.update({ where: { id: rider.id }, data: { isActive: true } });
    await db.volunteerProfile.update({ where: { id: rider.volunteerProfile!.id }, data: { verificationStatus: "PENDING", isOnDuty: false } });
    launch();
    const pending = await db.volunteerProfile.findUniqueOrThrow({ where: { id: rider.volunteerProfile!.id } });
    assert.equal(pending.verificationStatus, "PENDING");
    assert.equal(pending.isOnDuty, false);
  } finally {
    await db.$disconnect();
    await admin.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await admin.$disconnect();
  }
});
