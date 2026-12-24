import { pickupEta } from "@/lib/rescue-recovery";
import { coordinates } from "@/lib/locations";
import { notifyRescue } from "@/lib/db/rescue-outreach";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { MissionRouteStage } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { UserRole } from "@/lib/constants/roles";
import { apiError, ApiError, object, requireAuth, textField } from "@/lib/api";
import { missionDto, missionHistoryDto, missionInclude } from "@/lib/db/missions";
import { withClaimLock } from "@/lib/db/handover";
import { enumField, expireOpenDonations } from "@/lib/db/rescue";
import { isCoordinates } from "@/lib/locations";
import { emitRescueEvent } from "@/lib/realtime/rescue-events";

export async function GET(request: Request) {
  try {
    const { user } = await requireAuth(UserRole.VOLUNTEER);
    if (!user.volunteerProfileId) throw new ApiError(403, "A volunteer profile is required.");
    await expireOpenDonations();
    const id = new URL(request.url).searchParams.get("claimId");
    if (id) {
      const row = await prisma.claim.findFirst({ where: { id, volunteerProfileId: user.volunteerProfileId }, include: missionInclude });
      if (!row) throw new ApiError(404, "Mission not found for your account.");
      return NextResponse.json({ mission: missionDto(row) });
    }
    const rows = await prisma.claim.findMany({ where: { volunteerProfileId: user.volunteerProfileId, status: { in: ["ASSIGNED", "PICKED_UP", "DELIVERED", "DISTRIBUTED", "DISPUTED", "CANCELLED", "EXPIRED"] } }, include: missionInclude, orderBy: { updatedAt: "desc" }, take: 100 });
    const active = rows.find((r) => r.status === "ASSIGNED" || r.status === "PICKED_UP" || (r.status === "DISPUTED" && ["ASSIGNED", "PICKED_UP"].includes(r.incidentHoldStatus || "")));
    const completed = rows.filter((r) => ["DELIVERED", "DISTRIBUTED", "DISPUTED", "CANCELLED", "EXPIRED"].includes(r.status));
    const volunteer = await prisma.volunteerProfile.findUniqueOrThrow({ where: { id: user.volunteerProfileId }, select: { completedRescues: true } });
    return NextResponse.json({ activeMission: active ? missionDto(active) : null, completedHistory: completed.map(missionHistoryDto), completedRescues: volunteer.completedRescues });
  } catch (error) { return apiError(error); }
}

export async function PATCH(request: Request) {
  try {
    const { user } = await requireAuth(UserRole.VOLUNTEER);
    const body = object(await request.json());
    const id = textField(body.claimId, "claimId", 160);
    if (body.action === "release") {
      let releasedTitle = "";
      let releasedId = "";
      await withClaimLock(id, user, async (tx, claim) => {
        if (!user.volunteerProfileId || claim.volunteerProfileId !== user.volunteerProfileId || claim.volunteer?.verificationStatus !== "VERIFIED") {
          throw new ApiError(403, "Only the assigned volunteer can release this mission.");
        }
        if (claim.status !== "ASSIGNED" || claim.donation.status !== "ASSIGNED") {
          throw new ApiError(409, "Only missions before pickup can be released back to dispatch.");
        }
        const now = new Date();
        releasedId = claim.donationId;
        releasedTitle = claim.donation.title;
        await tx.claim.update({
          where: { id },
          data: {
            status: "RESERVED",
            volunteerProfileId: null,
            assignedAt: null,
            estimatedPickupAt: null,
            dispatchRestartedAt: now,
            routeStage: "assigned",
            volunteerLatitude: null,
            volunteerLongitude: null,
            volunteerLocationAt: null,
            volunteerGpsSession: null,
          },
        });
        await tx.donation.update({ where: { id: claim.donationId }, data: { status: "RESERVED" } });
        await tx.handoverChallenge.updateMany({ where: { claimId: id, consumedAt: null }, data: { expiresAt: now } });
        await tx.notification.createMany({
          data: [
            { userId: claim.donation.donor.userId, type: "VOLUNTEER", title: "Volunteer released mission", message: `${user.displayName} released ${claim.donation.title}. Returned to dispatch.`, href: `/donor/donations/${claim.donationId}` },
            { userId: claim.ngo.userId, type: "VOLUNTEER", title: "Volunteer released mission", message: `${user.displayName} released ${claim.donation.title}. Finding another rider.`, href: `/ngo/claims/${id}` },
          ],
        });
      });
      await notifyRescue(releasedId);
      emitRescueEvent("mission.released", `${user.displayName} released ${releasedTitle || "rescue mission"}`, { claimId: id });
      return NextResponse.json({ success: true, released: true });
    }
    if (body.action === "location" || body.action === "stopLocation") {
      const stop = body.action === "stopLocation";
      const sessionId = textField(body.sessionId, "sessionId", 64, !stop);
      const result = await withClaimLock(id, user, async (tx, claim) => {
        if (!user.volunteerProfileId || claim.volunteerProfileId !== user.volunteerProfileId || claim.volunteer?.verificationStatus !== "VERIFIED") {
          throw new ApiError(403, "Only the assigned volunteer can share live GPS for this mission.");
        }
        if (stop) {
          // A late stop from an older tab must leave the current session alone.
          if (sessionId !== claim.volunteerGpsSession) return { success: true, stoppedAt: null };
          const stopped = await tx.claim.update({
            where: { id }, data: { volunteerGpsSession: null, estimatedPickupAt: null }, select: { updatedAt: true },
          });
          return { success: true, stoppedAt: stopped.updatedAt.toISOString() };
        }
        if (!["ASSIGNED", "PICKED_UP"].includes(claim.status)) {
          throw new ApiError(409, "Live GPS is only active while a mission is assigned or picked up.");
        }
        const numberOrValue = (value: unknown) => typeof value === "string" && value.trim() ? Number(value) : value;
        const point = { latitude: numberOrValue(body.latitude), longitude: numberOrValue(body.longitude) };
        if (!isCoordinates(point)) {
          throw new ApiError(422, "Provide valid GPS latitude and longitude coordinates.");
        }
        if (sessionId && sessionId !== claim.volunteerGpsSession) {
          throw new ApiError(409, "GPS sharing has stopped for this session.");
        }
        const liveSession = sessionId || (body.startSharing === true ? randomUUID() : null);
        const now = new Date();
        const pickup = coordinates(claim.donation.pickupLatitude, claim.donation.pickupLongitude);
        await tx.claim.update({
          where: { id },
          data: {
            volunteerLatitude: Number(point.latitude.toFixed(6)),
            volunteerLongitude: Number(point.longitude.toFixed(6)),
            volunteerLocationAt: now,
            volunteerGpsSession: liveSession,
            estimatedPickupAt: liveSession && pickup && claim.status === "ASSIGNED" ? pickupEta(point, pickup, now) : null,
          },
        });
        return { success: true, sessionId: liveSession, riderCoordinates: point, riderLocationAt: now.toISOString() };
      });
      emitRescueEvent("location.updated", stop ? "Rider GPS sharing ended" : "Rider location updated", { claimId: id });
      return NextResponse.json(result);
    }
    const stage = enumField(body.stage, Object.values(MissionRouteStage), "mission stage");
    await withClaimLock(id, user, async (tx, claim) => {
      if (!user.volunteerProfileId || claim.volunteerProfileId !== user.volunteerProfileId || claim.volunteer?.verificationStatus !== "VERIFIED") throw new ApiError(403, "Only the assigned volunteer can update this mission.");
      const next = claim.status === "ASSIGNED" ? { assigned: "en_route_pickup", en_route_pickup: "at_pickup" }[claim.routeStage as "assigned" | "en_route_pickup"] : claim.status === "PICKED_UP" ? { cargo_loaded: "en_route_dropoff", en_route_dropoff: "at_dropoff" }[claim.routeStage as "cargo_loaded" | "en_route_dropoff"] : undefined;
      if (!next || stage !== next) throw new ApiError(409, "Follow the mission sequence. Pickup and completion require OTP verification.");
      await tx.claim.update({ where: { id }, data: { routeStage: stage } });
    });
    emitRescueEvent("location.updated", `${user.displayName} advanced route stage to ${stage}`, { claimId: id });
    return NextResponse.json({ success: true });
  } catch (error) { return apiError(error); }
}
