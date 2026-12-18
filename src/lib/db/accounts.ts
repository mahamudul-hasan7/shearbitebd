import { Prisma, FoodCategory } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { DBUser } from "@/lib/db/database";
import { UserRole } from "@/lib/constants/roles";
import { hashPassword, isPasswordHashed } from "@/lib/auth/password";
import { consumeEmailVerificationToken } from "@/lib/auth/email-otp";
import { ApiError } from "@/lib/api";

export const accountInclude = {
  donorProfile: true,
  ngoProfile: true,
  volunteerProfile: true,
  addresses: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }, { id: "asc" }] },
} satisfies Prisma.UserInclude;
export type AccountRow = Prisma.UserGetPayload<{ include: typeof accountInclude }>;
export interface AuthAccount extends DBUser {
  donorProfileId?: string;
  ngoProfileId?: string;
  volunteerProfileId?: string;
  reactivationVersion?: number;
  googleConnected?: boolean;
  emailVerified?: boolean;
  hasPassword?: boolean;
  avatarUrl?: string;
}

export function normalizePhone(value: string) {
  return value.replace(/[\s()-]/g, "").replace(/^(?:\+?880)/, "0");
}

export function toAuthAccount(row: AccountRow): AuthAccount {
  return {
    id: row.id, email: row.email, password: row.password ?? undefined, displayName: row.displayName,
    role: row.role as UserRole, phone: row.phone ?? undefined, createdAt: row.createdAt.toISOString(),
    profile: row.registrationDetails as DBUser["profile"],
    donorProfileId: row.donorProfile?.id, ngoProfileId: row.ngoProfile?.id, volunteerProfileId: row.volunteerProfile?.id,
    ...(row.deactivatedAt ? { reactivationVersion: row.accessVersion } : {}),
    googleConnected: Boolean(row.googleSub),
    emailVerified: Boolean(row.emailVerifiedAt),
    hasPassword: Boolean(row.password),
    avatarUrl: row.avatarUrl ?? undefined,
  };
}

export async function findAccount(identifier: string) {
  const login = identifier.trim().toLowerCase();
  const normalized = normalizePhone(login);
  const lookup: Prisma.UserWhereInput = login === "admin"
    ? { username: "admin", role: "ADMIN" }
    : { OR: [{ email: login }, ...(/^01[3-9]\d{8}$/.test(normalized) ? [{ normalizedPhone: normalized }] : [])] };
  const row = await prisma.user.findFirst({
    where: { deletedAt: null, AND: [lookup, { OR: [{ isActive: true }, { deactivatedAt: { not: null } }] }] },
    include: accountInclude,
  });
  return row ? toAuthAccount(row) : undefined;
}

export type GoogleAccountLookup =
  | { status: "authenticated"; user: AuthAccount }
  | { status: "unverified_conflict" }
  | { status: "blocked" }
  | { status: "not_found" };

export async function resolveOrLinkGoogleAccount({
  sub,
  email,
  picture,
}: {
  sub: string;
  email: string;
  picture?: string;
}): Promise<GoogleAccountLookup> {
  const cleanEmail = email.trim().toLowerCase();
  const bySub = await prisma.user.findUnique({ where: { googleSub: sub }, include: accountInclude });
  if (bySub) {
    if ((!bySub.isActive && !bySub.deactivatedAt) || bySub.deletedAt) return { status: "blocked" };
    if (!bySub.emailVerifiedAt) {
      await prisma.user.update({ where: { id: bySub.id, deletedAt: null, googleSub: sub }, data: { emailVerifiedAt: new Date() } });
    }
    return { status: "authenticated", user: toAuthAccount(bySub) };
  }

  const byEmail = await prisma.user.findUnique({ where: { email: cleanEmail }, include: accountInclude });
  if (!byEmail) return { status: "not_found" };
  if ((!byEmail.isActive && !byEmail.deactivatedAt) || byEmail.deletedAt) return { status: "blocked" };
  if (byEmail.googleSub || !byEmail.emailVerifiedAt) return { status: "unverified_conflict" };

  const linked = await prisma.user.update({
    where: { id: byEmail.id, email: cleanEmail, AND: { googleSub: null }, deletedAt: null, accessVersion: byEmail.accessVersion },
    data: {
      googleSub: sub,
      ...(picture && !byEmail.avatarUrl ? { avatarUrl: picture } : {}),
    },
    include: accountInclude,
  });
  return { status: "authenticated", user: toAuthAccount(linked) };
}

export async function createAccount(
  input: Omit<DBUser, "id" | "createdAt"> & {
    id?: string;
    createdAt?: string;
    verified?: boolean;
    googleSub?: string | null;
    emailVerifiedAt?: Date | null;
    avatarUrl?: string | null;
    emailVerificationToken?: string;
  },
) {
  const details = input.profile ?? {};
  const hashedPassword = input.password
    ? isPasswordHashed(input.password)
      ? input.password
      : await hashPassword(input.password)
    : null;
  return prisma.$transaction(async (tx) => {
    let emailVerifiedAt = input.emailVerifiedAt ?? null;
    if (input.emailVerificationToken) {
      const consumed = await consumeEmailVerificationToken(tx, input.email, "REGISTER", input.emailVerificationToken);
      if (!consumed) {
        throw new ApiError(400, "ইমেইল যাচাই কোডটি সঠিক নয় বা মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার যাচাই করুন।");
      }
      emailVerifiedAt = new Date();
    }
    const user = await tx.user.create({ data: {
      id: input.id, email: input.email.trim().toLowerCase(), password: hashedPassword,
      passwordUpdatedAt: hashedPassword ? new Date() : null,
      googleSub: input.googleSub ?? null,
      emailVerifiedAt,
      avatarUrl: input.avatarUrl ?? null,
      displayName: input.displayName.trim(), role: input.role, phone: input.phone,
      normalizedPhone: input.phone ? normalizePhone(input.phone) : null,
      registrationDetails: details as Prisma.InputJsonValue,
      createdAt: input.createdAt ? new Date(input.createdAt) : undefined,
    } });
    const address = await tx.address.create({ data: {
      id: `address-${randomUUID()}`, ownerId: user.id, label: "Primary address", isPrimary: true,
      addressLine: details.address || "", area: details.serviceAreas?.[0] || details.city || "Dhaka", city: details.city || "Dhaka",
      latitude: details.coordinates?.latitude ?? null, longitude: details.coordinates?.longitude ?? null,
    } });
    const verificationStatus = input.verified ? "VERIFIED" : "PENDING";
    if (user.role === "DONOR") {
      const donorTypes = ["INDIVIDUAL", "CAFETERIA", "RESTAURANT", "BAKERY", "EVENT_ORGANIZER"] as const;
      const type = details.donorType?.toUpperCase();
      await tx.donorProfile.create({ data: { userId: user.id, organizationName: details.organizationName || user.displayName, donorType: donorTypes.find((item) => item === type) || "INDIVIDUAL", bfsaCertNumber: details.bfsaCertNumber, verificationStatus } });
    } else if (user.role === "NGO") {
      await tx.nGOProfile.create({ data: {
        userId: user.id, organizationName: details.organizationName || user.displayName,
        registrationNumber: details.registrationNumber || "", summary: details.notes || "", mission: "", vision: "",
        publicEmail: user.email, publicPhone: user.phone || "", authorizedContactUserId: user.id,
        serviceAreas: details.serviceAreas || [address.area], beneficiaryTypes: details.beneficiaryType ? [details.beneficiaryType] : [],
        capacityMealsPerDay: details.capacityMealsPerDay || 100, acceptedFoodCategories: Object.values(FoodCategory), verificationStatus,
      } });
    } else if (user.role === "VOLUNTEER") {
      const methods = ["WALKING", "BICYCLE", "MOTORCYCLE", "VAN", "CAR"] as const;
      await tx.volunteerProfile.create({ data: {
        userId: user.id, addressId: address.id, serviceAreas: details.serviceAreas || [address.area],
        availability: details.availability ? [details.availability] : [],
        transportMethod: methods.find((item) => item === details.transportMethod?.toUpperCase()) || "BICYCLE", verificationStatus,
      } });
    }
    await tx.userPreference.create({ data: { userId: user.id } });
    return toAuthAccount(await tx.user.findUniqueOrThrow({ where: { id: user.id }, include: accountInclude }));
  });
}
