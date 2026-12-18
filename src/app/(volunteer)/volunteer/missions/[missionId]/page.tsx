import { redirect } from "next/navigation";
import { currentMissionHref } from "@/components/navigation/navigation-state";
import { requirePortalRole } from "@/lib/auth/server";
import { UserRole } from "@/lib/constants/roles";
import { activeVolunteerMission } from "@/lib/db/rescue-access";
import { prisma } from "@/lib/prisma";
import { VolunteerMissionCockpit } from "@/features/volunteer-dashboard/volunteer-mission-cockpit";

export const metadata = {
  title: "রেসকিউ মিশন ককপিট",
  description: "টার্ন-বাই-টার্ন ঢাকা মেট্রো রুট, টেলিমেট্রি এবং কিউআর/ওটিপি ডিজিটাল হ্যান্ডওভার।",
};

export default async function VolunteerMissionPage({
  params,
}: {
  params: Promise<{ missionId: string }>;
}) {
  const { missionId } = await params;
  if (missionId === "current") {
    const { user } = await requirePortalRole(UserRole.VOLUNTEER);
    const volunteerProfileId = user.volunteerProfileId;
    const active = volunteerProfileId
      ? await prisma.claim.findFirst({
          where: { volunteerProfileId, ...activeVolunteerMission },
          select: { id: true },
        })
      : null;
    redirect(currentMissionHref(active ? `mission-${active.id}` : null));
  }
  return <VolunteerMissionCockpit missionId={missionId} />;
}
