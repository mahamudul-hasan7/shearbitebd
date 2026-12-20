import { computeCertificateDigest } from "@/lib/certificate";
import { prisma } from "@/lib/prisma";
import { VerifyCertificateView, type PublicCertificateData } from "@/components/certificate/verify-certificate-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Verify CSR Certificate" };

export default async function VerifyCertificatePage({
  params,
  searchParams,
}: {
  params: Promise<{ donationId: string }>;
  searchParams: Promise<{ code?: string }>;
}) {
  const { donationId } = await params;
  const { code } = await searchParams;
  const providedCode = code?.trim().toUpperCase();

  const donation = await prisma.donation.findUnique({
    where: { id: donationId },
    select: {
      id: true,
      title: true,
      status: true,
      estimatedMeals: true,
      approximateArea: true,
      donor: { select: { organizationName: true, user: { select: { displayName: true } } } },
      claims: {
        where: { status: "DISTRIBUTED" },
        orderBy: { updatedAt: "desc" },
        take: 1,
        select: {
          id: true,
          distributedAt: true,
          updatedAt: true,
          ngo: { select: { organizationName: true, user: { select: { displayName: true } } } },
          distributionRecord: { select: { mealsDistributed: true, beneficiariesServed: true } },
          impactRecord: { select: { estimatedCo2PreventedKg: true, estimatedWaterSavedLitres: true } },
        },
      },
    },
  });

  const claim = donation?.claims[0];
  if (!donation || donation.status !== "DISTRIBUTED" || !claim) {
    return <VerifyCertificateView data={{ state: "not_found", donationId }} />;
  }

  const meals = claim.distributionRecord?.mealsDistributed ?? donation.estimatedMeals;
  const expectedDigest = computeCertificateDigest(
    donation.id,
    claim.id,
    meals,
    claim.distributedAt?.toISOString() ?? "",
  );

  if (providedCode && providedCode !== expectedDigest) {
    return (
      <VerifyCertificateView
        data={{
          state: "mismatch",
          donationId: donation.id,
          providedCode,
        }}
      />
    );
  }

  const data: PublicCertificateData = {
    state: "verified",
    donationId: donation.id,
    expectedDigest,
    title: donation.title,
    donorName: donation.donor.organizationName || donation.donor.user.displayName,
    ngoName: claim.ngo.organizationName || claim.ngo.user.displayName,
    approximateArea: donation.approximateArea,
    mealsDistributed: meals,
    beneficiariesServed: claim.distributionRecord?.beneficiariesServed ?? meals,
    estimatedCo2PreventedKg:
      claim.impactRecord?.estimatedCo2PreventedKg ?? Number((meals * 1.25).toFixed(1)),
    estimatedWaterSavedLitres:
      claim.impactRecord?.estimatedWaterSavedLitres ?? Math.round(meals * 125),
    distributedAt: (claim.distributedAt ?? claim.updatedAt).toISOString(),
  };

  return <VerifyCertificateView data={data} />;
}
