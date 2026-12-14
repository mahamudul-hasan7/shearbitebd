import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { PrismaClient } from "@prisma/client";
import { loadDatabaseEnv } from "../scripts/database-env.mjs";
import { prepareShowcase } from "../scripts/showcase-data";
import { DEMO_EMAILS, SHOWCASE_DONATION_IDS, SHOWCASE_REQUEST_IDS, isDemoAccount } from "../src/lib/demo-data";
import { donationDto, donationInclude } from "../src/lib/db/rescue";
import { foodRequestDto, requestInclude } from "../src/lib/db/food-requests";
import { UserRole } from "../src/lib/constants/roles";
import type { AuthAccount } from "../src/lib/db/accounts";

test("presentation seed/reset is idempotent, labelled and cannot erase real work", { timeout: 60_000 }, async () => {
  loadDatabaseEnv();
  const sourceUrl = new URL(process.env.DATABASE_URL!);
  const schema = `presentation_test_${randomUUID().replaceAll("-", "")}`;
  const admin = new PrismaClient({ datasources: { db: { url: sourceUrl.href } } });
  const url = new URL(sourceUrl); url.searchParams.set("schema", schema);
  const db = new PrismaClient({ datasources: { db: { url: url.href } } });
  try {
    await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url.href }, stdio: "pipe" });
    const donor = await db.user.create({ data: { email: DEMO_EMAILS[0], displayName: "Demo donor", role: "DONOR", donorProfile: { create: { verificationStatus: "VERIFIED" } } }, include: { donorProfile: true } });
    const ngo = await db.user.create({ data: { email: DEMO_EMAILS[1], displayName: "Demo NGO", role: "NGO", ngoProfile: { create: { organizationName: "Demo NGO", registrationNumber: "DEMO", summary: "", mission: "", vision: "", publicEmail: DEMO_EMAILS[1], publicPhone: "", verificationStatus: "VERIFIED" } } }, include: { ngoProfile: true } });
    await db.user.create({ data: { email: DEMO_EMAILS[2], displayName: "Demo rider", role: "VOLUNTEER", volunteerProfile: { create: { verificationStatus: "VERIFIED" } } } });
    const real = await db.user.create({ data: { email: "ordinary@example.invalid", displayName: "Ordinary user", role: "DONOR", donorProfile: { create: { verificationStatus: "PENDING" } }, addresses: { create: { label: "Real user's saved address", area: "Dhaka", addressLine: "Preserve this address" } } }, include: { donorProfile: true, addresses: true } });
    const now = new Date("2030-01-10T08:00:00Z");
    const realPost = await db.donation.create({ data: { id: "ordinary-post", donorProfileId: real.donorProfile!.id, title: "Ordinary donation", description: "Keep this unchanged", category: "COOKED_MEAL", quantityValue: 10, estimatedMeals: 10, preparationTime: now, safePickupDeadline: new Date(now.getTime()+3600000), pickupAddressId: real.addresses[0].id, approximateArea: "Dhaka", contactName: real.displayName, contactPhone: "01700000000", windowStart: now, windowEnd: new Date(now.getTime()+3600000), sampleImageId: "packed-meals" } });
    const realSnapshot = JSON.stringify(await db.user.findUnique({ where: { id: real.id }, include: { donorProfile: true, addresses: true } }));
    assert.equal((await prepareShowcase(db, { now })).created, 7);
    assert.equal(await db.donation.count(), 8);
    assert.equal(await db.distributionRecord.count(), 4);
    assert.equal(await db.impactRecord.count(), 4);
    assert.equal(await db.photoAsset.count(), 4);
    assert.ok((await db.distributionRecord.findMany()).every(row => row.photoUrls.length && row.notes?.includes("DEMO")));
    const first = await db.donation.findUniqueOrThrow({ where: { id: SHOWCASE_DONATION_IDS[5] } });
    assert.equal((await prepareShowcase(db, { now: new Date(now.getTime()+86400000) })).created, 0);
    assert.equal((await db.donation.findUniqueOrThrow({ where: { id: first.id } })).updatedAt.getTime(), first.updatedAt.getTime(), "Preparing does not reset rehearsal progress");
    const viewer = { id: "test-viewer", email: "viewer@example.invalid", displayName: "Viewer", createdAt: now.toISOString(), role: UserRole.ADMIN } as AuthAccount;
    const demoRow = await db.donation.findUniqueOrThrow({ where: { id: first.id }, include: donationInclude });
    assert.equal(donationDto(demoRow, viewer).isDemo, true);
    assert.equal(donationDto(await db.donation.findUniqueOrThrow({ where: { id: realPost.id }, include: donationInclude }), viewer).isDemo, false, "A sample photo does not make a real post demo data");
    const request = await db.foodRequest.findUniqueOrThrow({ where: { id: SHOWCASE_REQUEST_IDS[0] }, include: requestInclude });
    assert.equal(foodRequestDto(request).isDemo, true);
    // A real donor record linked to a sample request prevents destructive reset.
    const mixedClaim = await db.claim.create({ data: { donationId: realPost.id, ngoProfileId: ngo.ngoProfile!.id, foodRequestId: request.id } });
    await assert.rejects(prepareShowcase(db, { reset: true, now }), /outside this demo/);
    assert.equal(await db.donation.count(), 8); assert.equal(await db.claim.count(), 6);
    await db.claim.delete({ where: { id: mixedClaim.id } });
    // Concurrent work is observed before reset can cascade-delete a sample root.
    const realNgo = await db.user.create({ data: { email: "ordinary-ngo@example.invalid", displayName: "Ordinary NGO", role: "NGO", ngoProfile: { create: { organizationName: "Ordinary NGO", registrationNumber: "ordinary", summary: "", mission: "", vision: "", publicEmail: "ordinary-ngo@example.invalid", publicPhone: "" } } }, include: { ngoProfile: true } });
    let unlock!: () => void, signalLocked!: (pid: number) => void;
    const held = new Promise<void>(resolve => { unlock = resolve; });
    const locked = new Promise<number>(resolve => { signalLocked = resolve; });
    const concurrentClaim = db.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM donations WHERE id = ${SHOWCASE_DONATION_IDS[4]} FOR UPDATE`;
      const [backend] = await tx.$queryRaw<Array<{ pid: number }>>`SELECT pg_backend_pid() AS pid`;
      signalLocked(backend.pid); await held;
      return tx.claim.create({ data: { donationId: SHOWCASE_DONATION_IDS[4], ngoProfileId: realNgo.ngoProfile!.id } });
    }, { timeout: 10_000 });
    const blocker = await locked;
    const resetting = prepareShowcase(db, { reset: true, now });
    const protectedReset = assert.rejects(resetting, /outside this demo/);
    try {
      let waiting = false;
      for (let i = 0; i < 200; i++) {
        const [state] = await admin.$queryRaw<Array<{ waiting: boolean }>>`SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE ${blocker} = ANY(pg_blocking_pids(pid))) AS waiting`;
        if (state.waiting) { waiting = true; break; }
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      assert.ok(waiting, "Reset must wait for concurrent work on a sample root");
    } finally { unlock(); }
    const protectedClaim = await concurrentClaim;
    await protectedReset;
    assert.ok(await db.claim.findUnique({ where: { id: protectedClaim.id } }));
    await db.claim.delete({ where: { id: protectedClaim.id } });
    // A protected user occupying one of the well-known IDs is never overwritten.
    await db.donation.update({ where: { id: first.id }, data: { donorProfileId: real.donorProfile!.id } });
    await assert.rejects(prepareShowcase(db, { reset: true, now }), /collision/);
    await db.donation.update({ where: { id: first.id }, data: { donorProfileId: donor.donorProfile!.id } });
    const later = new Date(now.getTime()+5*86400000);
    assert.equal((await prepareShowcase(db, { reset: true, now: later })).created, 7);
    assert.equal(await db.donation.count(), 8); assert.equal(await db.impactRecord.count(), 4, "Reset does not leave duplicate orphan impact records");
    assert.equal(await db.photoAsset.count(), 4, "Reset also replaces only the sample photo assets");
    assert.equal(await db.claim.count(), 5); assert.equal(await db.foodRequest.count(), 3);
    const fresh = await db.donation.findUniqueOrThrow({ where: { id: first.id } });
    assert.ok(fresh.preparationTime < later && fresh.safePickupDeadline > later);
    assert.equal(fresh.status, "AVAILABLE");
    assert.equal(await db.claim.count({ where: { donationId: fresh.id } }), 0);
    assert.deepEqual(await db.donation.findUnique({ where: { id: realPost.id } }), realPost);
    assert.equal(JSON.stringify(await db.user.findUnique({ where: { id: real.id }, include: { donorProfile: true, addresses: true } })), realSnapshot);
  } finally {
    await db.$disconnect();
    await admin.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await admin.$disconnect();
  }
});

test("demo identity uses exact reserved accounts, not similar names or email suffixes", () => {
  assert.equal(isDemoAccount(" DONOR@SHAREBITE.DEMO "), true);
  for (const email of [undefined, "admin@sharebite.local", "demo@example.com", "donor@sharebite.demo.example.com", "someone@sharebite.demo"]) assert.equal(isDemoAccount(email), false);
});
