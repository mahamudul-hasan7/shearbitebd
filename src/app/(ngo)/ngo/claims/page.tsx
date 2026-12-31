import { NGOClaimsList } from "@/features/claims/ngo-claims-list";

export const metadata = { title: "NGO Claims", description: "Search, filter, and coordinate active and completed NGO food-rescue claims." };

export default async function NGOClaimsPage({searchParams}: {searchParams: Promise<{task?:string}>}) {
  const {task} = await searchParams;
  return <NGOClaimsList key={task} task={task} />;
}
