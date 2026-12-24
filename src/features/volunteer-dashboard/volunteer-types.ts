import type { Coordinates } from "@/types/domain";
export type MissionStage =
  | "assigned"
  | "en_route_pickup"
  | "at_pickup"
  | "cargo_loaded"
  | "en_route_dropoff"
  | "at_dropoff"
  | "completed";

export type DutyStatus = "online" | "offline";

export interface AvailableDispatch {
  pickupAreaPin?: Coordinates;
  deliveryAreaPin?: Coordinates;
  sampleImageId?: string;
  isDemo?: boolean;
  id: string;
  claimId?: string;
  donationId?: string;
  isRealDb?: boolean;
  donorName: string;
  donorArea: string;
  donorPhone: string;
  donorContact: string;
  ngoName: string;
  ngoArea: string;
  ngoPhone: string;
  ngoContact: string;
  foodType: string;
  quantity: string;
  servings: number;
  expiresInMins: number;
  safeDeadline?: string;
  pickupWindowEnd?: string;
  urgency: "critical" | "high" | "normal";
  distanceKm: number;
  storageCondition: string;
  dietary: string;
  specialNote?: string;
  pickupOtp?: string;
  dropoffOtp?: string;
}

export interface VolunteerMission {
  isDemo?: boolean;
  volunteerProfileId?: string;
  pickupWindowStart?: string;
  pickupWindowEnd?: string;
  updatedAt?: string;
  publishedAt?: string;
  reservedAt?: string;
  pickedUpAt?: string;
  deliveredAt?: string;
  distributedAt?: string;
  cancellationReason?: string;
  pickupCoordinates?: Coordinates;
  dropoffCoordinates?: Coordinates;
  riderCoordinates?: Coordinates;
  riderLocationSharing?: boolean;
  riderLocationAt?: string;
  claimStatus?: string;
  incidentPaused?: boolean;
  id: string;
  claimId?: string;
  donorName: string;
  donorAddress: string;
  donorArea: string;
  donorPhone: string;
  donorContact: string;
  ngoName: string;
  ngoAddress: string;
  ngoArea: string;
  ngoPhone: string;
  ngoContact: string;
  foodTitle: string;
  quantity: string;
  servings: number;
  storageCondition: string;
  safeDeadline: string;
  distanceKm: number;
  estimatedTimeMins: number;
  currentStage: MissionStage;
  pickupOtp: string;
  dropoffOtp: string;
  cargoTemp: number; // °C
  riderSpeed: number; // km/h
  urgency: "critical" | "high" | "normal";
  assignedAt: string;
  routeStops: {
    pickup: string;
    expressway: string;
    dropoff: string;
  };
}

export interface VolunteerSquadProfile {
  id: string;
  fullName: string;
  role: string;
  squadRank: string;
  squadBadge: string;
  avatarInitials: string;
  bloodGroup: string;
  phone: string;
  emergencyContact: string;
  universityAffiliation: string;
  vehicleType: string;
  vehicleRegNo: string;
  bfsaCertificationId: string;
  rating: number;
  reviewsCount: number;
  totalRescuedMeals: number;
  completedMissions: number;
  onTimeRate: number;
  joinedDate: string;
}

export interface CompletedMissionRecord {
  isDemo?: boolean;
  id: string;
  missionNumber: string;
  occurredAt?: string;
  awaitingDistribution?: boolean;
  date: string;
  time: string;
  donorName: string;
  donorArea: string;
  ngoName: string;
  ngoArea: string;
  foodTitle: string;
  quantity: string;
  servings: number;
  distanceKm: number;
  durationMins: number;
  deliverySpeedNote: string;
  cargoTempHandover: number;
  foodValueSavedEstimated: number;
  verificationToken: string;
  status: "delivered_verified" | "cancelled" | "expired" | "disputed" | "late_handled";
  stoppedAtLabel?: string;
  completedSteps?: number;
  totalSteps?: number;
  outcomeReason?: string;
  progressSteps?: Array<{ id: string; label: string; done: boolean; current: boolean }>;
  ngoRating: number;
  ngoFeedback: string;
}

