import { teamActor } from "@/lib/db/team";
import { NextResponse } from "next/server";
import { apiError, object, requireAuth, textField } from "@/lib/api";
import { getDistribution, saveDistribution } from "@/lib/db/fulfillment";
import { emitRescueEvent } from "@/lib/realtime/rescue-events";
import { fireAndForgetPush } from "@/lib/push/web-push";

export async function GET(request: Request) {
  try { const { user } = await requireAuth(); return NextResponse.json({ distribution: await getDistribution(textField(new URL(request.url).searchParams.get("claimId"), "claimId", 160), user), serverTime: new Date().toISOString() }); }
  catch (error) { return apiError(error); }
}

export async function POST(request: Request) {
  try {
    const { user } = await requireAuth(); const body = object(await request.json());
    const actor = await teamActor(user, body.teamId, "FIELD_STAFF");
    const input = object(body.input);
    if (actor.team && input.distributedAt === undefined) input.distributedAt = new Date().toISOString();
    const { distribution, pushRecipients } = await saveDistribution(textField(body.claimId, "claimId", 160), input, actor);
    emitRescueEvent("distribution.completed", "Beneficiary distribution recorded & CSR certificate ready");
    for (const recipient of pushRecipients) {
      fireAndForgetPush([recipient.userId], {
        title: "খাবার বিতরণ সম্পন্ন হয়েছে!",
        body: `${distribution.mealsDistributed} বেলার খাবার ${distribution.beneficiariesServed} জন মানুষের কাছে পৌঁছেছে।`,
        url: recipient.url,
        tag: `distribution-${distribution.claimId}`,
      });
    }
    return NextResponse.json({ distribution }, { status: 201 });
  } catch (error) { return apiError(error); }
}
