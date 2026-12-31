import type {
  DietaryType,
  FoodCategory,
  IncidentStatus,
  IncidentType,
  NotificationType,
  PriorityLevel,
  QuantityUnit,
  RequestType,
  StorageCondition,
  TransportMethod,
  VerificationStatus,
} from "@/lib/constants/domain";
import type { UserRole } from "@/lib/constants/roles";
import type { ClaimStatus, DonationStatus, RequestStatus } from "@/lib/constants/statuses";

export type EntityId = string;
export type ISODateTime = string;

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface Address {
  id: EntityId;
  label: string;
  division: string;
  district: string;
  city: string;
  area: string;
  addressLine: string;
  postalCode?: string;
  landmark?: string;
  coordinates?: Coordinates;
  isPrimary: boolean;
}

export interface User {
  id: EntityId;
  email: string;
  displayName: string;
  phone?: string;
  avatarUrl?: string;
  role: UserRole;
  isActive: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface DonorProfile {
  id: EntityId;
  userId: EntityId;
  donorType: "INDIVIDUAL" | "CAFETERIA" | "RESTAURANT" | "BAKERY" | "EVENT_ORGANIZER";
  organizationName?: string;
  addressIds: EntityId[];
  verificationStatus: VerificationStatus;
  rating?: number;
  totalDonations: number;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface NGOProfile {
  id: EntityId;
  userId: EntityId;
  organizationName: string;
  registrationNumber: string;
  summary: string;
  mission: string;
  vision: string;
  values: string[];
  beneficiaryTypes: string[];
  acceptedFoodCategories: FoodCategory[];
  authorizedContactUserId: EntityId;
  addressIds: EntityId[];
  serviceAreas: string[];
  capacityMealsPerDay: number;
  peopleHelped: number;
  foundedYear: number;
  publicEmail: string;
  publicPhone: string;
  galleryUrls: string[];
  verificationStatus: VerificationStatus;
  verificationDocumentName?: string;
  rating?: number;
  completedRescues: number;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type NGOTeamRole = "OWNER" | "COORDINATOR" | "FIELD_STAFF" | "VIEWER";
export type NGOTeamMemberStatus = "ACTIVE" | "INVITED";

export interface NGOTeamMember {
  id: EntityId;
  ngoProfileId: EntityId;
  name: string;
  email: string;
  role: NGOTeamRole;
  status: NGOTeamMemberStatus;
  joinedAt?: ISODateTime;
  createdAt: ISODateTime;
}

export interface VolunteerProfile {
  id: EntityId;
  userId: EntityId;
  addressId: EntityId;
  serviceAreas: string[];
  transportMethod: TransportMethod;
  availability: string[];
  isOnDuty: boolean;
  dutyStartedAt?: ISODateTime | null;
  dutyVersion: number;
  verificationStatus: VerificationStatus;
  identityDocumentName?: string;
  completedRescues: number;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface FoodSafetyDeclaration {
  freshlyPrepared: boolean;
  properlyCovered: boolean;
  noVisibleSpoilage: boolean;
  storedAccordingToDeclaration: boolean;
  allergensDisclosed: boolean;
  pickupDeadlineConfirmed: boolean;
  donorAccuracyConfirmed: boolean;
  declaredByUserId: EntityId;
  declaredAt: ISODateTime;
}

export interface DonationQuantity {
  value: number;
  unit: QuantityUnit;
  estimatedMeals: number;
}

export interface PrivateContact {
  name: string;
  phone: string;
  email?: string;
}

export interface DonationPickup {
  addressId: EntityId;
  approximateArea: string;
  distanceKm?: number;
  contact: PrivateContact;
  windowStart: ISODateTime;
  windowEnd: ISODateTime;
  directions?: string;
}

export interface Donation {
  isDemo?: boolean;
  sampleImageId?: string;
  id: EntityId;
  donorProfileId: EntityId;
  preferredNgoProfileId?: EntityId;
  title: string;
  description: string;
  category: FoodCategory;
  dietaryTypes: DietaryType[];
  quantity: DonationQuantity;
  preparationTime: ISODateTime;
  safePickupDeadline: ISODateTime;
  storageCondition: StorageCondition;
  foodCondition: "FRESHLY_PREPARED" | "SAME_DAY" | "PACKAGED";
  allergens: string[];
  photoUrls: string[];
  specialInstructions?: string;
  pickup: DonationPickup;
  safetyDeclaration: FoodSafetyDeclaration;
  priority: PriorityLevel;
  status: DonationStatus;
  publishedAt?: ISODateTime;
  cancelledAt?: ISODateTime;
  cancellationReason?: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface DonationPickupView {
  approximateCoordinates?: Coordinates;
  approximateArea: string;
  distanceKm?: number;
  windowStart: ISODateTime;
  windowEnd: ISODateTime;
  sensitiveDetailsVisible: boolean;
  exactAddress?: Address;
  contact?: PrivateContact;
  directions?: string;
}

export type DonationView = Omit<Donation, "pickup"> & {
  pickup: DonationPickupView;
  latestClaim?: Claim;
};

export interface Claim {
  donorOrganization?: string;
  receiptRecorded?: boolean;
  distributionBlocked?: boolean;
  distributionRecorded?: boolean;
  dispatchRestartedAt?: ISODateTime;
  selfPickup?: boolean;
  foodRequestId?: EntityId;
  requestMealsAllocated?: number;
  id: EntityId;
  donationId: EntityId;
  ngoProfileId: EntityId;
  volunteerProfileId?: EntityId;
  status: ClaimStatus;
  matchScore: number;
  reservedAt: ISODateTime;
  assignedAt?: ISODateTime;
  pickedUpAt?: ISODateTime;
  deliveredAt?: ISODateTime;
  distributedAt?: ISODateTime;
  estimatedPickupAt?: ISODateTime;
  estimatedDeliveryAt?: ISODateTime;
  pickupVerificationToken?: string;
  deliveryVerificationToken?: string;
  riderCoordinates?: Coordinates;
  riderLocationSharing?: boolean;
  riderLocationAt?: ISODateTime;
  updatedAt: ISODateTime;
  routeStage?: "assigned" | "en_route_pickup" | "at_pickup" | "cargo_loaded" | "en_route_dropoff" | "at_dropoff" | "completed";
}

export interface FoodRequest {
  isDemo?: boolean;
  mealsFulfilled?: number;
  mealsReserved?: number;
  remainingMeals?: number;
  linkedClaims?: Array<{ id: string; donationId: string; title: string; status: ClaimStatus; mealsAllocated: number; mealsDistributed: number }>;
  id: EntityId;
  ngoProfileId: EntityId;
  title: string;
  requestType: RequestType;
  priority: PriorityLevel;
  priorityReason?: string;
  supportingDocumentNames: string[];
  purpose: string;
  recipientType: string;
  categories: FoodCategory[];
  dietaryTypes: DietaryType[];
  specificPreferences?: string;
  allergensOrRestrictions: string[];
  peopleToServe: number;
  mealsNeeded: number;
  neededWhen: "ASAP" | "TODAY" | "TOMORROW" | "CUSTOM";
  neededBy: ISODateTime;
  preferredTimeSlot?: string;
  deliveryAddressId: EntityId;
  locationType: "SHELTER" | "COMMUNITY_CENTER" | "OTHER";
  deliveryLocation: {
    coordinates?: Coordinates;
    addressLine: string;
    area: string;
    city: string;
    landmark?: string;
    instructions?: string;
  };
  notes?: string;
  status: RequestStatus;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface Notification {
  id: EntityId;
  userId: EntityId;
  type: NotificationType;
  priority: PriorityLevel;
  title: string;
  message: string;
  href?: string;
  createdAt: ISODateTime;
  readAt?: ISODateTime;
}

export type AppLanguage = "EN" | "BN";
export type TextSizePreference = "SMALL" | "MEDIUM" | "LARGE";
export type LocationPermissionState = "GRANTED" | "DENIED" | "NOT_REQUESTED";

export interface UserPreferences {
  userId: EntityId;
  pushNotifications: boolean;
  emailNotifications: boolean;
  locationPermission: LocationPermissionState;
  language: AppLanguage;
  textSize: TextSizePreference;
  updatedAt: ISODateTime;
}

export interface ImpactRecord {
  id: EntityId;
  claimId?: EntityId;
  donorProfileId?: EntityId;
  ngoProfileId?: EntityId;
  recordedAt: ISODateTime;
  mealsRescued: number;
  foodWeightKg: number;
  beneficiariesServed: number;
  estimatedCo2PreventedKg: number;
  estimatedWaterSavedLitres?: number;
  estimateMethodology: string;
}

export interface IncidentReport {
  blocksRescue?: boolean;
  decision?: "RESUME" | "REJECT_FOOD" | null;
  reporterName?: string;
  reporterRole?: string;
  reviews?: Array<{ id: string; actorLabel: string; status: IncidentStatus; decision?: "RESUME" | "REJECT_FOOD" | null; note: string; createdAt: string }>;
  id: EntityId;
  claimId: EntityId;
  reportedByUserId: EntityId;
  type: IncidentType;
  severity: PriorityLevel;
  description: string;
  evidenceUrls: string[];
  preferredContactMethod: "PHONE" | "EMAIL" | "IN_APP";
  status: IncidentStatus;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  resolvedAt?: ISODateTime;
}

export type DeliveryFoodCondition = "GOOD" | "ACCEPTABLE" | "DAMAGED_POOR";

export interface DeliveryReceipt {
  id: EntityId;
  claimId: EntityId;
  ngoProfileId: EntityId;
  expectedQuantity: number;
  actualQuantity: number;
  quantityUnit: QuantityUnit;
  foodCondition: DeliveryFoodCondition;
  quantityMismatchConfirmed: boolean;
  distributionBlocked: boolean;
  verificationMethod: "OTP" | "QR" | "FALLBACK_CODE";
  notes?: string;
  photoNames: string[];
  photoUrls?: string[];
  receivedAt: ISODateTime;
  createdAt: ISODateTime;
}

export interface DistributionRecord {
  id: EntityId;
  claimId: EntityId;
  ngoProfileId: EntityId;
  beneficiariesServed: number;
  mealsDistributed: number;
  adultsServed?: number;
  childrenServed?: number;
  distributedAt: ISODateTime;
  addressId: EntityId;
  notes?: string;
  photoUrls: string[];
  photoNames?: string[];
  beneficiaryConsentConfirmed: boolean;
  createdAt: ISODateTime;
}

export interface ViewerContext {
  userId?: EntityId;
  role?: UserRole;
  donorProfileId?: EntityId;
  ngoProfileId?: EntityId;
  volunteerProfileId?: EntityId;
}

export interface MockAppState {
  users: User[];
  addresses: Address[];
  donorProfiles: DonorProfile[];
  ngoProfiles: NGOProfile[];
  ngoTeamMembers: NGOTeamMember[];
  volunteerProfiles: VolunteerProfile[];
  donations: Donation[];
  claims: Claim[];
  requests: FoodRequest[];
  notifications: Notification[];
  userPreferences: UserPreferences[];
  impactRecords: ImpactRecord[];
  incidentReports: IncidentReport[];
  deliveryReceipts: DeliveryReceipt[];
  distributionRecords: DistributionRecord[];
}
