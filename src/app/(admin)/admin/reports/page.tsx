import { ReportsWorkspace } from "@/features/admin/reports-workspace";

export const metadata = { title: "Admin reports & support" };

export default async function Page({ searchParams }: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  return <ReportsWorkspace support={tab === "support"} />;
}
