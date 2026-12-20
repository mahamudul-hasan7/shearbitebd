import { NextResponse } from "next/server";
import { apiError, requireAuth } from "@/lib/api";
import { UserRole } from "@/lib/constants/roles";
import { getExpirySchedulerStatus, runExpirySweep } from "@/lib/realtime/expiry-scheduler";

export async function GET() {
  try {
    await requireAuth(UserRole.ADMIN);
    return NextResponse.json(getExpirySchedulerStatus(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST() {
  try {
    await requireAuth(UserRole.ADMIN);
    const result = await runExpirySweep();
    return NextResponse.json(
      { ...result, status: getExpirySchedulerStatus() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiError(error);
  }
}
