import { NextResponse } from "next/server";
import { ApiError, apiError, object, requireAuth, textField } from "@/lib/api";
import { UserRole } from "@/lib/constants/roles";
import { prisma } from "@/lib/prisma";
import { ROUTES } from "@/lib/routes";

const fields = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  createdAt: true,
} as const;
const active = { isActive: true, deletedAt: null };
async function owner() {
  const { user } = await requireAuth(UserRole.NGO);
  if (!user.ngoProfileId) throw new ApiError(403, "NGO profile required.");
  return { userId: user.id, ngoProfileId: user.ngoProfileId };
}

export async function GET() {
  try {
    const { userId, ngoProfileId } = await owner();
    const [members, memberships] = await prisma.$transaction([
      prisma.nGOTeamMember.findMany({
        where: { ngoProfileId },
        orderBy: { createdAt: "asc" },
        select: { ...fields, memberUserId: true },
      }),
      prisma.nGOTeamMember.findMany({
        where: { memberUserId: userId, ngoProfile: { user: active } },
        select: {
          id: true,
          role: true,
          status: true,
          ngoProfile: { select: { organizationName: true } },
        },
      }),
    ]);
    return NextResponse.json(
      {
        members: members.map(({ memberUserId, ...row }) => ({
          ...row,
          linked: Boolean(memberUserId),
        })),
        memberships: memberships.map(({ ngoProfile, ...row }) => ({
          ...row,
          organization: ngoProfile.organizationName,
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { userId, ngoProfileId } = await owner();
    const body = object(await request.json());
    const name = textField(body.name, "name", 120);
    const email = textField(body.email, "email", 180).toLowerCase();
    const role = body.role;
    if (role !== "COORDINATOR" && role !== "FIELD_STAFF" && role !== "VIEWER")
      throw new ApiError(422, "Choose a team role.");
    const member = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM ngo_profiles WHERE id = ${ngoProfileId} FOR UPDATE`;
      const org = await tx.nGOProfile.findFirst({
        where: {
          id: ngoProfileId,
          verificationStatus: "VERIFIED",
          user: active,
        },
      });
      if (!org)
        throw new ApiError(403, "Your NGO must be verified to invite members.");
      const account = await tx.user.findFirst({
        where: {
          ...active,
          email: { equals: email, mode: "insensitive" },
          role: "NGO",
          ngoProfile: { verificationStatus: "VERIFIED" },
        },
        select: { id: true },
      });
      if (!account || account.id === userId)
        throw new ApiError(422, "Enter another verified NGO account's email.");
      const previous = await tx.nGOTeamMember.findFirst({
        where: { ngoProfileId, email: { equals: email, mode: "insensitive" } },
      });
      if (previous?.memberUserId)
        throw new ApiError(409, "This team member is already listed.");
      const data = {
        ngoProfileId,
        memberUserId: account.id,
        name,
        email,
        role: role as "COORDINATOR" | "VIEWER" | "FIELD_STAFF",
        status: "INVITED" as const,
        joinedAt: null,
      };
      const saved = previous
        ? await tx.nGOTeamMember.update({
            where: { id: previous.id },
            data,
            select: fields,
          })
        : await tx.nGOTeamMember.create({ data, select: fields });
      await tx.notification.create({
        data: {
          userId: account.id,
          type: "SYSTEM",
          title: "NGO team invitation",
          message: org.organizationName,
          href: ROUTES.ngo.team,
        },
      });
      return saved;
    });
    return NextResponse.json(
      { member: { ...member, linked: true } },
      { status: 201 },
    );
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { userId } = await owner();
    const body = object(await request.json());
    const id = textField(body.id, "membership", 160);
    const where = { id, memberUserId: userId, status: "INVITED" as const };
    if (body.action === "decline") {
      const removed = await prisma.nGOTeamMember.deleteMany({ where });
      if (!removed.count) throw new ApiError(404, "Invitation unavailable.");
    } else if (body.action === "accept") {
      const result = await prisma.nGOTeamMember.updateMany({
        where: {
          ...where,
          ngoProfile: { verificationStatus: "VERIFIED", user: active },
          memberUser: {
            ...active,
            ngoProfile: { verificationStatus: "VERIFIED" },
          },
        },
        data: { status: "ACTIVE", joinedAt: new Date() },
      });
      if (!result.count) throw new ApiError(409, "Invitation unavailable.");
    } else throw new ApiError(422, "Choose an invitation action.");
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { ngoProfileId, userId } = await owner();
    const id = textField(
      new URL(request.url).searchParams.get("id"),
      "id",
      160,
    );
    const result = await prisma.nGOTeamMember.deleteMany({
      where: { id, OR: [{ ngoProfileId }, { memberUserId: userId }] },
    });
    if (!result.count) throw new ApiError(404, "Team member not found.");
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiError(error);
  }
}
