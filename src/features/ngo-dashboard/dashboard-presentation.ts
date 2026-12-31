import { ACTIVE_CLAIM_STATUSES } from "../claims/types";
import { ClaimStatus } from "@/lib/constants/statuses";
import { earliestCollection } from "@/lib/pickup-deadline";
import { distanceKm, isCoordinates } from "@/lib/locations";
import type { ProfileBundle } from "@/services/profile.service";
import type { DonationView } from "@/types/domain";
import type { NGOActiveClaim } from "./types";

export const NEARBY_RADIUS_KM = 15;
const priority: Partial<Record<ClaimStatus,number>> = { DELIVERED:1, PICKED_UP:2, ASSIGNED:3, RESERVED:4 };

export function orderActiveClaims(items: NGOActiveClaim[]) {
  return items.filter(({ claim }) => ACTIVE_CLAIM_STATUSES.has(claim.status)).sort((a, b) => {
    const stage = (priority[a.claim.status] ?? 99) - (priority[b.claim.status] ?? 99);
    if (stage) return stage;
    const beforePickup = a.claim.status === ClaimStatus.RESERVED || a.claim.status === ClaimStatus.ASSIGNED;
    const time = beforePickup
      ? earliestCollection(a.donation, b.donation)
      : Date.parse(a.donation.safePickupDeadline) - Date.parse(b.donation.safePickupDeadline);
    return time || a.claim.id.localeCompare(b.claim.id);
  });
}

export function nearbyOverview(profile: ProfileBundle, donations: DonationView[]) {
  const saved = profile.addresses.find(address => address.isPrimary) || profile.addresses[0];
  const origin = isCoordinates(saved?.coordinates) ? saved.coordinates : undefined;
  const located = donations.map(donation => ({...donation,pickup:{...donation.pickup,distanceKm:origin && isCoordinates(donation.pickup.approximateCoordinates) ? distanceKm(origin,donation.pickup.approximateCoordinates) : undefined}}));
  const unmappedDonations = donations.filter(donation => !isCoordinates(donation.pickup.approximateCoordinates)).length;
  const measuredNearby = located.filter(donation => donation.pickup.distanceKm !== undefined && donation.pickup.distanceKm <= NEARBY_RADIUS_KM).length;
  return { donations:located, hasLocation:Boolean(origin), unmappedDonations, availableNearby:!origin || (unmappedDonations > 0 && measuredNearby === 0) ? null : measuredNearby };
}

export function claimNextStep(status: ClaimStatus) {
  return ({
    RESERVED:{label:"Arrange food collection",description:"A rider needs to accept this delivery."},
    ASSIGNED:{label:"Follow the pickup",description:"The rider has been assigned to collect the food."},
    PICKED_UP:{label:"Open delivery handover",description:"Show the delivery QR or code to the rider when the food arrives."},
    DELIVERED:{label:"Continue receipt and distribution",description:"Delivery is verified. Check the receipt and distribution record."},
    DISPUTED:{label:"Review the reported issue",description:"This rescue is paused while the issue is reviewed."},
  } as Partial<Record<ClaimStatus,{label:string;description:string}>>)[status] || {label:"View rescue details",description:"Check the saved status before continuing."};
}

// Several donations can share the same public area pin. Keep their
// individual links and never group by the private pickup address.
export function foodPinGroups(foods: DonationView[]) {
  const groups = new Map<string,DonationView[]>();
  for (const food of foods) {
    const point = food.pickup.approximateCoordinates;
    if (!isCoordinates(point)) continue;
    const key = point.latitude + "," + point.longitude;
    const group = groups.get(key);
    if (group) group.push(food);
    else groups.set(key, [food]);
  }
  return groups;
}
