import { refreshDemoWindows, showcaseInclude } from "./showcase-refresh";
import { readFile } from "node:fs/promises";
import { normalizePhoto } from "../src/lib/db/photos";
import { activeVolunteerMission } from "../src/lib/db/rescue-access";
import { Prisma, type PrismaClient } from "@prisma/client";
import { DEMO_EMAILS, SHOWCASE_DONATION_IDS, SHOWCASE_REQUEST_IDS } from "../src/lib/demo-data";

export async function prepareShowcase(db: PrismaClient, { reset = false, refreshExpired = false, now = new Date() }: { reset?: boolean; refreshExpired?: boolean; now?: Date } = {}) {
  const source = await readFile(new URL("../public/images/donor-active-meal.png", import.meta.url));
  const proof = await normalizePhoto(new File([new Uint8Array(source)], "DEMO illustrative sample - not evidence of a real event.png", { type: "image/png" }));
  return db.$transaction(async tx => {
    // Lock the sample owners and roots before inspecting cross-account links.
    // Concurrent claims must commit before the safety check, or wait until reset ends.
    await tx.$queryRaw(Prisma.sql`SELECT id FROM users WHERE email IN (${Prisma.join([...DEMO_EMAILS])}) ORDER BY id FOR UPDATE`);
    await tx.$queryRaw(Prisma.sql`SELECT id FROM donations WHERE id IN (${Prisma.join([...SHOWCASE_DONATION_IDS])}) ORDER BY id FOR UPDATE`);
    await tx.$queryRaw(Prisma.sql`SELECT id FROM food_requests WHERE id IN (${Prisma.join([...SHOWCASE_REQUEST_IDS])}) ORDER BY id FOR UPDATE`);
    await tx.$queryRaw(Prisma.sql`SELECT id FROM claims WHERE "donationId" IN (${Prisma.join([...SHOWCASE_DONATION_IDS])}) ORDER BY id FOR UPDATE`);
    const users = await tx.user.findMany({ where: { email: { in: [...DEMO_EMAILS] } }, include: { donorProfile: true, ngoProfile: true, volunteerProfile: true } });
    const donor = users.find(u => u.email === DEMO_EMAILS[0]);
    const ngo = users.find(u => u.email === DEMO_EMAILS[1]);
    const rider = users.find(u => u.email === DEMO_EMAILS[2]);
    if (!donor?.donorProfile || !ngo?.ngoProfile || !rider?.volunteerProfile || users.some(u => !u.isActive || u.deletedAt))
      throw new Error("Demo accounts are unavailable. Seed demo accounts and check their Admin access first.");
    if ([donor.donorProfile.verificationStatus, ngo.ngoProfile.verificationStatus, rider.volunteerProfile.verificationStatus].some(status => status !== "VERIFIED"))
      throw new Error("Demo accounts need full verification. Review them in Admin before preparing the showcase.");
    const donationIds: string[] = [...SHOWCASE_DONATION_IDS], requestIds: string[] = [...SHOWCASE_REQUEST_IDS];
    const existing = await tx.donation.findMany({ where: { id: { in: donationIds } }, include: showcaseInclude });
    const requests = await tx.foodRequest.findMany({ where: { id: { in: requestIds } }, include: { claims: true } });
    // Never overwrite an ID collision or remove records belonging to another user.
    if (existing.some(d => d.donorProfileId !== donor.donorProfile!.id) || requests.some(r => r.ngoProfileId !== ngo.ngoProfile!.id))
      throw new Error("Showcase ID collision: existing non-demo records were preserved.");
    const otherRiderMission = await tx.claim.findFirst({ where: { volunteerProfileId: rider.volunteerProfile.id, donationId: reset ? { notIn: donationIds } : { not: "don_showcase_active_1" }, ...activeVolunteerMission }, select: { id: true } });
    if (otherRiderMission && (reset || (!refreshExpired && !existing.some(d => d.id === "don_showcase_active_1"))))
      throw new Error("Finish the rider's other active mission before restoring the showcase. Existing work was preserved.");
    if (reset) {
      const allowedUsers = users.map(u => u.id);
      const mixed = existing.some(d => d.preferredNgoProfileId && d.preferredNgoProfileId !== ngo.ngoProfile!.id || d.photos.some(p => !allowedUsers.includes(p.ownerId)) || d.claims.some(c =>
        c.ngoProfileId !== ngo.ngoProfile!.id || (c.volunteerProfileId && c.volunteerProfileId !== rider.volunteerProfile!.id) ||
        (c.foodRequestId && !requestIds.includes(c.foodRequestId)) || c.photos.some(p => !allowedUsers.includes(p.ownerId)) || c.incidentReports.some(r => !allowedUsers.includes(r.reportedByUserId)))) ||
        requests.some(r => r.claims.some(c => !donationIds.includes(c.donationId)));
      if (mixed) throw new Error("Reset stopped: showcase data is linked to records outside this demo. Nothing was deleted.");
      const claimIds = existing.flatMap(d => d.claims.map(c => c.id));
      await tx.impactRecord.deleteMany({ where: { claimId: { in: claimIds } } });
      await tx.donation.deleteMany({ where: { id: { in: donationIds } } });
      await tx.foodRequest.deleteMany({ where: { id: { in: requestIds } } });
    }
    for (const [id, ownerId] of [[`showcase-donor-${donor.id}`, donor.id], [`showcase-ngo-${ngo.id}`, ngo.id]]) {
      const address = await tx.address.findUnique({ where: { id } });
      if (address && address.ownerId !== ownerId) throw new Error("Showcase address collision: existing address was preserved.");
    }
    const refreshed = refreshExpired && !reset ? await refreshDemoWindows(tx, existing, requests, { ngo: ngo.ngoProfile.id, rider: rider.volunteerProfile.id }, now) : 0;
    const donorAddress = await tx.address.upsert({ where: { id: `showcase-donor-${donor.id}` }, update: {}, create: {
      id: `showcase-donor-${donor.id}`, ownerId: donor.id, label: "DEMO pickup", area: "Badda, Dhaka", addressLine: "Demo campus kitchen, Badda, Dhaka", latitude: 23.7979, longitude: 90.4496,
    } });
    const ngoAddress = await tx.address.upsert({ where: { id: `showcase-ngo-${ngo.id}` }, update: {}, create: {
      id: `showcase-ngo-${ngo.id}`, ownerId: ngo.id, label: "DEMO community hub", area: "Badda, Dhaka", addressLine: "Demo community hub, Badda, Dhaka", latitude: 23.7805, longitude: 90.4262,
    } });
    const plans = [
      { id: donationIds[0], title: "Community Biryani Packs", meals: 85, days: 6, status: "DISTRIBUTED" },
      { id: donationIds[1], title: "Rice & Chicken Curry Trays", meals: 60, days: 4, status: "DISTRIBUTED" },
      { id: donationIds[2], title: "Bakery & Sandwich Boxes", meals: 45, days: 2, status: "DISTRIBUTED" },
      { id: donationIds[3], title: "Community Polao Surplus", meals: 95, days: 1, status: "DISTRIBUTED" },
      { id: donationIds[4], title: "Fresh Banquet Meal Trays", meals: 55, days: 0, status: "AVAILABLE" },
      { id: donationIds[5], title: "Campus Lunch Packs", meals: 65, days: 0, status: "ASSIGNED" },
      { id: donationIds[6], title: "Community Khichuri Boxes", meals: 35, days: 0, status: "RESERVED" },
    ] as const;
    let created = 0;
    for (const plan of plans) {
      if (!reset && existing.some(d => d.id === plan.id)) continue;
      if (!reset && refreshExpired && plan.status === "ASSIGNED" && otherRiderMission) continue;
      const start = new Date(now.getTime() - plan.days * 86_400_000 - 30 * 60_000);
      const deadline = new Date(start.getTime() + 4 * 3_600_000);
      const at = (minutes: number) => new Date(start.getTime() + minutes * 60_000);
      await tx.donation.create({ data: {
        id: plan.id, donorProfileId: donor.donorProfile.id, title: plan.title,
        description: "DEMO — synthetic presentation record, not a real food donation.",
        category: "COOKED_MEAL", dietaryTypes: ["HALAL"], quantityValue: plan.meals, quantityUnit: "MEALS", estimatedMeals: plan.meals,
        preparationTime: at(-10), safePickupDeadline: deadline, storageCondition: "HOT_HOLDING", foodCondition: "FRESHLY_PREPARED",
        sampleImageId: plan.status === "AVAILABLE" ? "meal-trays" : "packed-meals", priority: "HIGH", status: plan.status,
        pickupLatitude: 23.7979, pickupLongitude: 90.4496, pickupAddressId: donorAddress.id, approximateArea: "Badda, Dhaka",
        contactName: donor.displayName, contactPhone: donor.phone || "01711000001", contactEmail: donor.email,
        windowStart: start, windowEnd: deadline, publishedAt: start, safetyDeclaredAt: start, createdAt: start, updatedAt: start,
      } });
      created++;
      if (plan.status === "AVAILABLE") continue;
      const complete = plan.status === "DISTRIBUTED";
      const claimId = plan.status === "ASSIGNED" ? "clm_showcase_active_1" : `clm_${plan.id}`;
      await tx.claim.create({ data: {
        id: claimId, donationId: plan.id, ngoProfileId: ngo.ngoProfile.id, volunteerProfileId: plan.status === "RESERVED" ? null : rider.volunteerProfile.id,
        status: plan.status, routeStage: complete ? "completed" : plan.status === "RESERVED" ? "assigned" : "en_route_pickup", reservedAt: at(0), assignedAt: plan.status === "RESERVED" ? null : at(5),
        pickedUpAt: complete ? at(15) : null, deliveredAt: complete ? at(30) : null, distributedAt: complete ? at(40) : null,
        createdAt: at(0), updatedAt: complete ? at(40) : at(5),
        deliveryAddressSnapshot: { id: ngoAddress.id, label: ngoAddress.label, area: ngoAddress.area, addressLine: ngoAddress.addressLine, coordinates: { latitude: 23.7805, longitude: 90.4262 } },
      } });
      if (!complete) continue;
      await tx.deliveryReceipt.create({ data: { claimId, ngoProfileId: ngo.ngoProfile.id, expectedQuantity: plan.meals, actualQuantity: plan.meals, quantityUnit: "MEALS", foodCondition: "GOOD", verificationMethod: "DEMO", notes: "DEMO — simulated receipt, not a real OTP handover.", receivedAt: at(30) } });
      const photo = await tx.photoAsset.create({ data: { ownerId: ngo.id, purpose: "DISTRIBUTION", ...proof, claimId, attachedAt: at(40) } });
      await tx.distributionRecord.create({ data: { claimId, ngoProfileId: ngo.ngoProfile.id, beneficiariesServed: plan.meals, mealsDistributed: plan.meals, distributedAt: at(40), addressId: ngoAddress.id,
        notes: "DEMO — simulated distribution. The attached image is an illustrative sample, not evidence of a real event.", photoUrls: [`/api/photos/${photo.id}`], photoNames: ["DEMO illustrative sample"] } });
      await tx.impactRecord.create({ data: { claimId, donorProfileId: donor.donorProfile.id, ngoProfileId: ngo.ngoProfile.id, recordedAt: at(40), mealsRescued: plan.meals, foodWeightKg: plan.meals * 0.45, beneficiariesServed: plan.meals, estimatedCo2PreventedKg: plan.meals * 1.25, estimateMethodology: "DEMO illustrative estimate (not measured impact): 0.45 kg food and 1.25 kg CO2e per meal." } });
    }
    for (const [i, id] of requestIds.entries()) {
      await tx.foodRequest.upsert({ where: { id }, update: {}, create: { id, ngoProfileId: ngo.ngoProfile.id, deliveryAddressId: ngoAddress.id, title: ["Shelter Dinner Request", "Community Lunch Support", "Evening Kitchen Meals"][i], purpose: "DEMO — synthetic community meal request", recipientType: "SHELTER_RESIDENTS", categories: ["COOKED_MEAL"], peopleToServe: [140, 90, 115][i], mealsNeeded: [140, 90, 115][i], neededBy: new Date(now.getTime() + 24 * 3_600_000), deliveryArea: "Badda, Dhaka", deliveryCity: "Dhaka", deliveryLatitude: 23.7805, deliveryLongitude: 90.4262, deliveryAddressLine: ngoAddress.addressLine, status: "FINDING_MATCH" } });
    }
    // Calculate, rather than hard-code, counts so other activity is preserved.
    const completed = await tx.claim.count({ where: { volunteerProfileId: rider.volunteerProfile.id, status: { in: ["DELIVERED", "DISTRIBUTED"] } } });
    await tx.volunteerProfile.update({ where: { id: rider.volunteerProfile.id }, data: { completedRescues: completed } });
    await tx.donorProfile.update({ where: { id: donor.donorProfile.id }, data: { totalDonations: await tx.donation.count({ where: { donorProfileId: donor.donorProfile.id, status: { not: "DRAFT" } } }) } });
    const distributions = await tx.distributionRecord.aggregate({ where: { ngoProfileId: ngo.ngoProfile.id }, _count: true, _sum: { beneficiariesServed: true } });
    await tx.nGOProfile.update({ where: { id: ngo.ngoProfile.id }, data: { completedRescues: distributions._count, peopleHelped: distributions._sum.beneficiariesServed || 0 } });
    for (const user of users) {
      await tx.notification.upsert({ where: { id: `showcase-ready-${user.id}` }, update: {}, create: { id: `showcase-ready-${user.id}`, userId: user.id, title: "DEMO presentation data", message: "Synthetic sample records are ready. DEMO labels distinguish them from ordinary activity.", href: user.role === "DONOR" ? "/donor/dashboard" : user.role === "NGO" ? "/ngo/dashboard" : "/volunteer/dashboard" } });
    }
    return { created, refreshed, total: await tx.donation.count({ where: { id: { in: donationIds } } }), reset };
  }, { timeout: 30_000 });
}
