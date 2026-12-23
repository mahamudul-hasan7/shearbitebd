import type { Prisma } from "@prisma/client";
import { ApiError, textField } from "@/lib/api";
import type { AuthAccount } from "./accounts";
import { prisma } from "@/lib/prisma";

type Access = "VIEWER" | "COORDINATOR" | "FIELD_STAFF";
type TeamActor = AuthAccount & { team?: { id: string; ownerId: string } };

export async function membership(
  user: AuthAccount,
  id: string,
  role?: Access,
  db: Prisma.TransactionClient = prisma,
) {
  const row = await db.nGOTeamMember.findFirst({
    where: {
      id,
      memberUserId: user.id,
      status: "ACTIVE",
      role: role ?? { not: "OWNER" },
      memberUser: {
        isActive: true,
        deletedAt: null,
        role: "NGO",
        ngoProfile: { verificationStatus: "VERIFIED" },
      },
      ngoProfile: {
        verificationStatus: "VERIFIED",
        user: { isActive: true, deletedAt: null },
      },
    },
    select: {
      id: true,
      role: true,
      ngoProfileId: true,
      ngoProfile: {
        select: {
          userId: true,
          organizationName: true,
          acceptedFoodCategories: true,
        },
      },
    },
  });
  if (!row)
    throw new ApiError(
      403,
      "This team action requires an active membership with the right role.",
    );
  return row;
}

// Scope only a single claim or distribution request. Never change the login or the owner's personal profile.
export async function teamActor(
  user: AuthAccount,
  teamId: unknown,
  role: Exclude<Access, "VIEWER">,
): Promise<TeamActor> {
  if (teamId === undefined) return user;
  const row = await membership(
    user,
    textField(teamId, "membership", 160),
    role,
  );
  return {
    ...user,
    ngoProfileId: row.ngoProfileId,
    team: { id: row.id, ownerId: row.ngoProfile.userId },
  };
}

export async function teamOwner(
  tx: Prisma.TransactionClient,
  actor: TeamActor,
  role: Exclude<Access, "VIEWER">,
) {
  if (!actor.team) return actor.id;
  // A removal and the operation it governs must not race.
  await tx.$queryRaw`SELECT id FROM ngo_team_members WHERE id = ${actor.team.id} FOR SHARE`;
  const row = await membership(actor, actor.team.id, role, tx);
  if (
    row.ngoProfileId !== actor.ngoProfileId ||
    row.ngoProfile.userId !== actor.team.ownerId
  )
    throw new ApiError(403, "Team membership changed. Refresh and try again.");
  return row.ngoProfile.userId;
}
