import { NextResponse } from "next/server";
import { ApiError, apiError, object, requireAuth, textField } from "@/lib/api";
import { isMissionChatClosed } from "@/lib/constants/statuses";
import { prisma } from "@/lib/prisma";
import { claimVisibility } from "@/lib/db/rescue-access";
import { withClaimLock } from "@/lib/db/handover";

type Context = { params: Promise<{ claimId: string }> };
const pageSize = 50;
const select = {
  id: true, body: true, createdAt: true,
  sender: { select: { id: true, displayName: true, role: true } },
} as const;

async function participant() {
  const { user } = await requireAuth();
  if (user.role === "ADMIN") throw new ApiError(403, "Mission participants only.");
  return user;
}

function cursor(value: unknown) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0 || id > 2147483647) throw new ApiError(422, "Invalid message reference.");
  return id;
}

export async function GET(request: Request, context: Context) {
  try {
    const user = await participant();
    const { claimId } = await context.params;
    const params = new URL(request.url).searchParams;
    const result = await prisma.$transaction(async tx => {
      const member = await tx.claim.findFirst({ where: { id: claimId, ...claimVisibility(user) }, select: { id: true, status: true } });
      if (!member) throw new ApiError(404, "Mission not found for your account.");
      const closed = isMissionChatClosed(member.status);
      if (params.has("summary")) {
        const read = await tx.missionChatRead.findUnique({ where: { claimId_userId: { claimId, userId: user.id } } });
        const unread = await tx.missionMessage.count({ where: { claimId, senderId: { not: user.id }, id: { gt: read?.lastId ?? 0 } } });
        return { unread, closed };
      }
      const after = params.get("after"), before = params.get("before");
      const rows = await tx.missionMessage.findMany({
        where: { claimId, id: after ? { gt: cursor(after) } : before ? { lt: cursor(before) } : undefined },
        orderBy: { id: after ? "asc" : "desc" }, take: pageSize + 1, select,
      });
      const page = rows.slice(0, pageSize);
      return { messages: after ? page : page.reverse(), more: rows.length > pageSize, closed };
    }, { isolationLevel: "RepeatableRead" });
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request, context: Context) {
  try {
    const user = await participant();
    const { claimId } = await context.params;
    const data = object(await request.json());
    const body = textField(data.body, "message", 1000);
    const requestId = textField(data.requestId, "request ID", 64);
    const message = await withClaimLock(claimId, user, async (tx, claim) => {
      if (isMissionChatClosed(claim.status)) {
        throw new ApiError(409, "Mission chat is closed after completion or cancellation.");
      }
      const key = { claimId, senderId: user.id, requestId };
      const previous = await tx.missionMessage.findUnique({ where: { claimId_senderId_requestId: key }, select });
      if (previous && previous.body !== body) throw new ApiError(409, "Message request already used.");
      return previous ?? tx.missionMessage.create({ data: { ...key, body }, select });
    });
    return NextResponse.json({ message });
  } catch (error) { return apiError(error); }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await participant();
    const { claimId } = await context.params;
    const lastId = cursor(object(await request.json()).lastId);
    await withClaimLock(claimId, user, async tx => {
      const message = await tx.missionMessage.findFirst({ where: { claimId, id: lastId }, select: { id: true } });
      if (!message) throw new ApiError(422, "Invalid message reference.");
      await tx.$executeRaw`INSERT INTO mission_chat_reads ("claimId", "userId", "lastId") VALUES (${claimId}, ${user.id}, ${lastId})
        ON CONFLICT ("claimId", "userId") DO UPDATE SET "lastId" = GREATEST(mission_chat_reads."lastId", EXCLUDED."lastId")`;
    });
    return NextResponse.json({ success: true });
  } catch (error) { return apiError(error); }
}
