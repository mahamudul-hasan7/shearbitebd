import { NextResponse } from "next/server";
import { ApiError, apiError, requireAuth } from "@/lib/api";
import { dispatchPushToUsers, isWebPushConfigured } from "@/lib/push/web-push";

export async function POST() {
  try {
    const { user } = await requireAuth();
    if (!isWebPushConfigured()) {
      throw new ApiError(503, "Web Push notifications are not configured on this server.");
    }
    const targetUrl =
      user.role === "ADMIN"
        ? "/admin/dashboard"
        : user.role === "NGO"
          ? "/ngo/notifications"
          : user.role === "VOLUNTEER"
            ? "/volunteer/notifications"
            : "/donor/notifications";

    const result = await dispatchPushToUsers([user.id], {
      title: "ShareBite BD — টেস্ট নোটিফিকেশন",
      body: "আপনার ডিভাইসে রিয়েল-টাইম Web Push নোটিফিকেশন সফলভাবে চালু হয়েছে!",
      url: targetUrl,
      tag: "sharebite-test-push",
    });
    return NextResponse.json({ ok: result.sent > 0, ...result });
  } catch (error) {
    return apiError(error);
  }
}
