import { PickupUrgency } from "@/components/donation/pickup-urgency";
import { useMemo } from "react";
import { RefreshCw } from "lucide-react";
import { LocationMap } from "@/components/maps/location-map";
import { RescueClock } from "@/components/donor/rescue-clock";
import { Button } from "@/components/ui/button";
import { useClock } from "@/lib/hooks/use-clock";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { getUiLocale } from "@/lib/i18n/locale";
import { pickupDeadline } from "@/lib/pickup-deadline";
import { recoveryPlan } from "@/lib/rescue-recovery";
import type { DonationView } from "@/types/domain";

export function NgoSearchPanel({
  donation,
  refresh,
  stale,
}: {
  donation: DonationView;
  refresh: () => void;
  stale: boolean;
}) {
  const tx = useUiText();
  const now = useClock();
  const cutoff = pickupDeadline(donation.safePickupDeadline, donation.pickup.windowEnd);
  const start = new Date(donation.publishedAt || donation.createdAt);
  const { open, ngoRadius } = recoveryPlan(
    start,
    new Date(cutoff),
    now ? new Date(now) : start,
    donation.priority,
  );
  const position = donation.pickup.exactAddress?.coordinates;
  const label = donation.pickup.approximateArea;
  const points = useMemo(
    () => (position ? [{ id: "pickup", coordinates: position, label, searchRadiusKm: ngoRadius }] : []),
    [label, position, ngoRadius],
  );
  const radius = tx("NGO search radius: {0} km", ngoRadius.toLocaleString(getUiLocale()));
  return (
    <section
      data-testid="ngo-search"
      className="liquid-glass-card grid min-w-0 gap-3 rounded-3xl p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{tx(open ? "Waiting for an NGO" : "Pickup window ended")}</h2>
        {open && <PickupUrgency cutoff={Date.parse(cutoff)} />}
        {open && <RescueClock deadline={cutoff} status={donation.status} compact />}
      </div>
      {open && !stale && (
        <>
          <p className="text-sm text-muted-600">{tx("Your post is still open.")}</p>
          {position && (
            <>
              <LocationMap points={points} label={radius} className="h-40 sm:h-64" />
              <p className="text-center text-sm font-semibold">{radius}</p>
            </>
          )}
        </>
      )}
      <Button fullWidth onClick={refresh} leftIcon={<RefreshCw size={16} />}>
        {tx("Check status")}
      </Button>
    </section>
  );
}
