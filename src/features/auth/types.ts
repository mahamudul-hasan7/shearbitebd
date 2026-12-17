import type { UserRole } from "@/lib/constants/roles";
import type { Coordinates } from "@/types/domain";

export type RegistrationRole = "donor" | "ngo" | "volunteer";

export interface RegistrationData {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  donorType: string;
  organizationName: string;
  registrationNumber: string;
  beneficiaryType: string;
  address: string;
  coordinates: Coordinates | null;
  city: string;
  transport: string;
  availability: string;
  notes: string;
}

export const INITIAL_REGISTRATION_DATA: RegistrationData = {
  fullName: "",
  email: "",
  phone: "",
  password: "",
  confirmPassword: "",
  donorType: "individual",
  organizationName: "",
  registrationNumber: "",
  beneficiaryType: "shelter",
  address: "",
  coordinates: null,
  city: "Dhaka",
  transport: "bicycle",
  availability: "weekends",
  notes: "",
};

export type RegistrationErrorKey = keyof RegistrationData | "terms" | "document" | "form";
export type RegistrationErrors = Partial<Record<RegistrationErrorKey, string>>;

export interface MockAuthSession {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  signedInAt: string;
  donorProfileId?: string;
  ngoProfileId?: string;
  volunteerProfileId?: string;
  emailVerified?: boolean;
  googleConnected?: boolean;
  hasPassword?: boolean;
}
