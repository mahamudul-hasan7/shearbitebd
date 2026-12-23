import { NextResponse } from "next/server";
import { allowDemoTools } from "@/lib/auth/demo-mode";
import { currentAuth } from "@/lib/auth/server";

export async function GET() {
  const auth = await currentAuth();
  return NextResponse.json({ session: auth?.session ?? null, demoMode: allowDemoTools() }, { headers: { "Cache-Control": "no-store" } });
}
