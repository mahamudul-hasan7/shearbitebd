/** Once food has been collected, only the food safety deadline applies. */
export function pickupDeadline(safeUntil: string, windowEnd?: string) {
  return windowEnd && Date.parse(windowEnd) < Date.parse(safeUntil) ? windowEnd : safeUntil;
}

export function missionDeadline(mission: {
  safeDeadline: string;
  pickupWindowEnd?: string;
  claimStatus?: string;
  pickedUpAt?: string;
}) {
  return mission.pickedUpAt || (mission.claimStatus && mission.claimStatus !== "ASSIGNED")
    ? mission.safeDeadline
    : pickupDeadline(mission.safeDeadline, mission.pickupWindowEnd);
}

type Food = { safePickupDeadline: string; pickup: { windowEnd: string } };

export function collectionTime(food: Food) {
  return Date.parse(pickupDeadline(food.safePickupDeadline, food.pickup.windowEnd));
}

export function earliestCollection(a: Food, b: Food) {
  return collectionTime(a) - collectionTime(b) ||
    Date.parse(a.safePickupDeadline) - Date.parse(b.safePickupDeadline);
}
