import { NextResponse } from "next/server";
import { apiError, requireAuth } from "@/lib/api";
import { UserRole } from "@/lib/constants/roles";
import { adminQueueCounts } from "@/lib/db/admin";
export async function GET() {
  try {
    await requireAuth(UserRole.ADMIN);
    return NextResponse.json(await adminQueueCounts(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiError(error);
  }
}
