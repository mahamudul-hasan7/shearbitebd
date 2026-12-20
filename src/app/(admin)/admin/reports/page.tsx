import { ReportsWorkspace } from "@/features/admin/reports-workspace";

export const metadata = { title: "Admin reports, analytics & support" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const activeTab = tab === "support" ? "support" : tab === "analytics" ? "analytics" : "reports";
  return <ReportsWorkspace activeTab={activeTab} />;
}
