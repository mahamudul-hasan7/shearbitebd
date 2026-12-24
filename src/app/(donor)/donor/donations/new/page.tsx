import { DonationWizard } from "@/features/donations/donation-wizard";

export const metadata = {
  title: "উদ্বৃত্ত খাবার পোস্ট করুন",
  description: "ক্যাফেটেরিয়া বা রেস্তোরাঁর তাজা অতিরিক্ত খাবারের বিবরণ ও পিকআপ তথ্য দিয়ে লাইভ ফিডে তালিকাভুক্ত করুন।",
};

export default async function NewDonationPage({ searchParams }: {
  searchParams: Promise<{ demo?: string | string[]; repeat?: string }>;
}) {
  const campusDemo = process.env.NEXT_PUBLIC_DEMO_BUILD === "true" && (await searchParams).demo === "campus-lunch";
  const { repeat } = await searchParams;
  return <DonationWizard repeat={!campusDemo && typeof repeat === "string" ? repeat : undefined} key={campusDemo ? "campus-lunch" : "standard"} campusDemo={campusDemo} />;
}