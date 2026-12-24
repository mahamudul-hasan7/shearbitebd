"use client";
import { DonationPhoto } from "@/components/donation/donation-photo";
import { DemoBadge } from "@/components/ui/demo-badge";
import type { ReactNode } from "react";
import { Building2, PackageOpen, Truck } from "lucide-react";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { useLanguage } from "@/lib/i18n/language-context";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  formatDonationQuantity,
  formatDonationQuantityBn,
} from "@/features/donations/donation-presentation";
import type { ClaimCoordinationDetails } from "@/services";
export function DeliveryClaimSummary({
  details,
  layout = "standard",
}: {
  details: ClaimCoordinationDetails;
  layout?: "standard" | "receipt" | "compact";
}) {
  const tx = useUiText(),
    { language } = useLanguage();
  const quantity =
    language === "bn"
      ? formatDonationQuantityBn(details.donation)
      : formatDonationQuantity(details.donation);
  return (
    <Card className="min-w-0 overflow-hidden">
      {layout === "standard" ? (
        <CardHeader
          title={details.donation.title}
          description={tx("Claim {0}", details.claim.id)}
          action={
            <>
              <DemoBadge show={details.donation.isDemo} />
              <StatusBadge status={details.claim.status} />
            </>
          }
        />
      ) : (
        <div className="flex items-center gap-3 p-3 lg:block lg:p-0">
          <div
            className={
              layout === "receipt"
                ? "relative h-20 w-20 shrink-0 overflow-hidden rounded-xl lg:h-64 lg:w-full lg:rounded-none"
                : "relative h-20 w-20 shrink-0 overflow-hidden rounded-xl lg:h-32 lg:w-full lg:rounded-none"
            }
          >
            <DonationPhoto thumbnail
              donation={details.donation}
              fill
              sizes="(max-width: 1023px) 80px, 36vw"
              className="object-cover"
            />
          </div>
          <div className="grid min-w-0 gap-1 [overflow-wrap:anywhere] lg:p-5">
            <h2 className="font-bold lg:text-xl">
              {details.donation.title}
              <DemoBadge show={details.donation.isDemo} />
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {details.donation.pickup.approximateArea}
              <StatusBadge status={details.claim.status} />
            </div>
            <p className="text-sm lg:hidden">
              {tx("Expected quantity")} · <strong>{quantity}</strong>
            </p>
          </div>
        </div>
      )}
      <CardContent
        className={
          layout === "standard"
            ? "grid gap-3 sm:grid-cols-3"
            : layout === "receipt"
              ? "grid min-w-0 grid-cols-2 gap-2 !p-3 !pt-0 text-sm lg:grid-cols-1 lg:!p-5 lg:!pt-0"
              : "hidden lg:grid"
        }
      >
        {layout !== "compact" && (
          <SummaryItem icon={<Building2 />} label={tx("Food donor")} value={details.donorOrganization} />
        )}
        <div className={layout === "standard" ? "contents" : "hidden lg:contents"}>
          <SummaryItem icon={<PackageOpen />} label={tx("Expected quantity")} value={quantity} />
        </div>
        {layout !== "compact" && (
          <SummaryItem
            icon={<Truck />}
            label={tx("Rescue partner")}
            value={details.volunteer?.displayName ?? tx("NGO pickup team")}
          >
            {details.volunteer && (
              <Badge tone="success" className="mt-2">
                {tx("Verified partner")}
              </Badge>
            )}
          </SummaryItem>
        )}
      </CardContent>
    </Card>
  );
}
function SummaryItem({
  icon,
  label,
  value,
  children,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-brand-50 p-3 [overflow-wrap:anywhere]">
      <span className="mt-1 shrink-0 text-brand-700 [&>svg]:size-5 sm:mt-0">{icon}</span>
      <div className="min-w-0">
        <p className="text-xs text-muted-600 sm:mt-2">{label}</p>
        <p className="mt-1 break-words font-bold text-ink-900">{value}</p>
        {children}
      </div>
    </div>
  );
}
