import type { DonationView } from "@/types/domain";
import { sampleDonationImage } from "@/lib/sample-donation-images";
import {
  DietaryType,
  FoodCategory,
  PriorityLevel,
  QuantityUnit,
  StorageCondition,
} from "@/lib/constants/domain";
import type { DonationDraft } from "@/features/donations/types";

export const DONATION_DRAFT_STORAGE_KEY = "sharebite.donor.donation-draft.v1";

function localDateTime(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function createInitialDonationDraft(now = new Date()): DonationDraft {
  const preparation = new Date(now);
  preparation.setMinutes(Math.floor(preparation.getMinutes() / 5) * 5, 0, 0);
  const pickupStart = new Date(now);
  const pickupEnd = new Date(preparation.getTime() + 150 * 60_000);
  const deadline = new Date(preparation.getTime() + 180 * 60_000);

  return {
    submissionKey: "",
    submittedAt: "",
    sampleImageId: "",
    preferredNgoProfileId: "",
    title: "",
    category: FoodCategory.COOKED_MEAL,
    dietaryType: DietaryType.HALAL,
    quantity: "",
    quantityUnit: QuantityUnit.MEALS,
    preparationTime: localDateTime(preparation),
    safePickupDeadline: localDateTime(deadline),
    storageCondition: StorageCondition.HOT_HOLDING,
    foodCondition: "FRESHLY_PREPARED",
    allergenInfo: "",
    description: "",
    specialInstructions: "",
    photoUrls: [],
    addressId: "",
    pickupAddress: "",
    approximateArea: "",
    contactPerson: "",
    phone: "",
    email: "",
    pickupWindowStart: localDateTime(pickupStart),
    pickupWindowEnd: localDateTime(pickupEnd),
    directions: "",
    freshlyPrepared: false,
    properlyCovered: false,
    noVisibleSpoilage: false,
    storedSafely: false,
    allergensCompleted: false,
    realisticDeadline: false,
    accuracyConfirmed: false,
    priority: PriorityLevel.MEDIUM,
  };
}

export function repeatDonation(food: DonationView): DonationDraft {
  const fresh = createInitialDonationDraft();
  return {
    ...fresh, title: food.title, category: food.category, description: food.description,
    quantity: String(food.quantity.value), quantityUnit: food.quantity.unit,
    dietaryType: food.dietaryTypes[0] ?? fresh.dietaryType, storageCondition: food.storageCondition,
    specialInstructions: food.specialInstructions ?? "", allergenInfo: food.allergens.join(", "),
    directions: food.pickup.directions ?? "", addressId: food.pickup.exactAddress?.id ?? "",
    preparationTime: "", safePickupDeadline: "", pickupWindowStart: "", pickupWindowEnd: "",
  };
}

export function createCampusLunchDraft(): DonationDraft {
  return {
    ...createInitialDonationDraft(),
    title: "Campus lunch demo · Vegetable khichuri",
    description: "Twenty individual boxes of rice, lentils and vegetables for a campus lunch pickup.",
    dietaryType: DietaryType.VEGETARIAN,
    quantity: "20",
    allergenInfo: "Mustard",
    directions: "Meet at the cafeteria collection counter at the saved pickup address.",
    sampleImageId: "packed-meals",
  };
}

export function restoreDonationDraft(value: unknown, fallback = createInitialDonationDraft()): DonationDraft {
  if (!value || typeof value !== "object") return fallback;
  const candidate = value as Partial<DonationDraft>;
  const restored = { ...fallback };

  for (const key of Object.keys(fallback) as Array<keyof DonationDraft>) {
    const fallbackValue = fallback[key];
    const candidateValue = candidate[key];
    if (typeof fallbackValue === "string" && typeof candidateValue === "string") {
      Object.assign(restored, { [key]: candidateValue });
    } else if (typeof fallbackValue === "boolean" && typeof candidateValue === "boolean") {
      Object.assign(restored, { [key]: candidateValue });
    } else if (Array.isArray(fallbackValue) && Array.isArray(candidateValue) && candidateValue.every((item) => typeof item === "string")) {
      Object.assign(restored, { [key]: [...candidateValue] });
    }
  }

  if (!Object.values(FoodCategory).includes(restored.category)) restored.category = fallback.category;
  if (!Object.values(DietaryType).includes(restored.dietaryType)) restored.dietaryType = fallback.dietaryType;
  if (!Object.values(QuantityUnit).includes(restored.quantityUnit)) restored.quantityUnit = fallback.quantityUnit;
  if (!Object.values(StorageCondition).includes(restored.storageCondition)) restored.storageCondition = fallback.storageCondition;
  if (!Object.values(PriorityLevel).includes(restored.priority)) restored.priority = fallback.priority;
  if (!["FRESHLY_PREPARED", "SAME_DAY", "PACKAGED"].includes(restored.foodCondition)) restored.foodCondition = fallback.foodCondition;
  restored.photoUrls = restored.photoUrls.filter((url) => /^\/api\/photos\/[a-f0-9-]{36}$/.test(url)).slice(0, 5);

  if (!sampleDonationImage(restored.sampleImageId) || restored.photoUrls.length) restored.sampleImageId = "";

  return restored;
}
