import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ApiError, apiError, object, requireAuth } from "@/lib/api";
import { UserRole } from "@/lib/constants/roles";
import { lockedVolunteerProfile, volunteerDutyDto } from "@/lib/db/volunteer-duty";
import { activeVolunteerMission } from "@/lib/db/rescue-access";

export async function GET() {
  try {
    const { user } = await requireAuth(UserRole.VOLUNTEER);
    if (!user.volunteerProfileId) throw new ApiError(403, "A volunteer profile is required.");
    const duty = await prisma.$transaction(async tx => {
      const profile = await lockedVolunteerProfile(tx, user.id, user.volunteerProfileId!);
      const active = await tx.claim.findFirst({ where: { volunteerProfileId: profile.id, ...activeVolunteerMission }, select: { id: true } });
      return volunteerDutyDto(profile, Boolean(active));
    });
    return NextResponse.json({ duty });
  } catch (error) { return apiError(error); }
}

export async function PATCH(request: Request) {
  try {
    const { user } = await requireAuth(UserRole.VOLUNTEER);
    if (!user.volunteerProfileId) throw new ApiError(403, "A volunteer profile is required.");
    const body = object(await request.json());
    if (typeof body.isOnDuty !== "boolean") throw new ApiError(422, "Choose duty ON or OFF.");
    const isOnDuty = body.isOnDuty;
    const duty = await prisma.$transaction(async (tx) => {
      // The assignment endpoint locks this same row: OFF and accepting a mission cannot bypass each other.
      const current = await lockedVolunteerProfile(tx, user.id, user.volunteerProfileId!);
      if (current.verificationStatus !== "VERIFIED") throw new ApiError(403, "Volunteer verification is required before going on duty.");
      const active = await tx.claim.findFirst({
        where: { volunteerProfileId: current.id, ...activeVolunteerMission },
        select: { id: true },
      });
      if (!isOnDuty && active) throw new ApiError(409, "Finish your active mission before turning duty off.");
      const profile = current.isOnDuty === isOnDuty ? current : await tx.volunteerProfile.update({ where: { id: current.id }, data: {
        isOnDuty, dutyStartedAt: isOnDuty ? new Date() : null, dutyVersion: { increment: 1 },
      } });
      return volunteerDutyDto(profile, Boolean(active));
    });
    return NextResponse.json({ duty });
  } catch (error) { return apiError(error); }
}
