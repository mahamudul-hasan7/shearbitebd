import { disabledDemoIdentity } from "@/lib/auth/demo-mode";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { DBUser } from "@/lib/db/database";
import { createAccount } from "@/lib/db/accounts";
import { Prisma } from "@prisma/client";
import { UserRole } from "@/lib/constants/roles";
import { authenticatedResponse, readObjectBody } from "@/lib/auth/server";
import { ApiError } from "@/lib/api";
import { isEmailDeliveryConfigured } from "@/lib/auth/mailer";
import { clearGoogleTransientCookie, decodeGooglePendingCookie, GOOGLE_PENDING_COOKIE } from "@/lib/auth/google-oauth";
import { isCoordinates } from "@/lib/locations";
import { validateBangladeshPhone, validateEmail, validatePassword } from "@/features/auth/validation";

export async function POST(request: Request) {
  const body = await readObjectBody(request);
  if (!body) return NextResponse.json({ error: "সঠিক তথ্য পাঠান।" }, { status: 400 });
  const jar = await cookies();
  const pendingGoogle = decodeGooglePendingCookie(jar.get(GOOGLE_PENDING_COOKIE)?.value);
  const usingGoogle = Boolean(
    pendingGoogle &&
      (body.useGoogle === true ||
        (typeof body.email === "string" && body.email.trim().toLowerCase() === pendingGoogle.email)),
  );
  const rawEmail = usingGoogle && pendingGoogle ? pendingGoogle.email : body.email;
  const rawPassword = typeof body.password === "string" ? body.password : "";
  const { fullName, organizationName, phone, role, details } = body;

  if (
    typeof rawEmail !== "string" ||
    (!usingGoogle && typeof body.password !== "string") ||
    typeof fullName !== "string" ||
    typeof phone !== "string" ||
    typeof role !== "string"
  ) {
    return NextResponse.json({ error: "নাম, ইমেইল, মোবাইল নম্বর, পাসওয়ার্ড ও ভূমিকা প্রয়োজন।" }, { status: 400 });
  }
  const resolvedRole = role.toUpperCase() as UserRole;
  const passwordError = usingGoogle && !rawPassword ? undefined : validatePassword(rawPassword);
  const validationError = validateEmail(rawEmail) || validateBangladeshPhone(phone) || passwordError;
  if (
    validationError ||
    disabledDemoIdentity(rawEmail.trim()) ||
    !fullName.trim() ||
    fullName.length > 120 ||
    rawEmail.length > 254 ||
    rawPassword.length > 256 ||
    ![UserRole.DONOR, UserRole.NGO, UserRole.VOLUNTEER].includes(resolvedRole) ||
    body.termsAccepted !== true ||
    (organizationName !== undefined && typeof organizationName !== "string")
  ) {
    return NextResponse.json({ error: validationError || "নাম, ভূমিকা ও শর্তাবলি গ্রহণের তথ্য সঠিকভাবে দিন।" }, { status: 400 });
  }
  if (!details || typeof details !== "object" || Array.isArray(details)) {
    return NextResponse.json({ error: "প্রয়োজনীয় প্রোফাইল তথ্য দিন।" }, { status: 400 });
  }
  const rawDetails = details as Record<string, unknown>;
  const profile: NonNullable<DBUser["profile"]> = {};
  for (const key of ["address", "donorType", "registrationNumber", "transportMethod", "bfsaCertNumber", "studentId", "city", "beneficiaryType", "availability", "notes"] as const) {
    if (rawDetails[key] !== undefined) {
      if (typeof rawDetails[key] !== "string" || rawDetails[key].length > 500) {
        return NextResponse.json({ error: "প্রোফাইল তথ্য সঠিক নয়।" }, { status: 400 });
      }
      profile[key] = rawDetails[key].trim();
    }
  }
  profile.organizationName = typeof organizationName === "string" ? organizationName.trim() : fullName.trim();
  if (isCoordinates(rawDetails.coordinates)) {
    profile.coordinates = { latitude: rawDetails.coordinates.latitude, longitude: rawDetails.coordinates.longitude };
  }
  if (!profile.address || (resolvedRole === UserRole.NGO && (!profile.registrationNumber || !profile.organizationName))) {
    return NextResponse.json({ error: "ঠিকানা এবং সংস্থার প্রয়োজনীয় নিবন্ধন তথ্য দিন।" }, { status: 400 });
  }
  if ((resolvedRole === UserRole.DONOR || resolvedRole === UserRole.NGO) && !isCoordinates(profile.coordinates)) {
    return NextResponse.json(
      { error: "মানচিত্রে আপনার অবস্থানের পিন নির্বাচন করুন (দাতা ও এনজিও নিবন্ধনের জন্য বাধ্যতামূলক)।" },
      { status: 400 },
    );
  }

  const emailVerificationToken =
    typeof body.emailVerificationToken === "string" ? body.emailVerificationToken.trim() : "";
  if (!usingGoogle && isEmailDeliveryConfigured() && !emailVerificationToken) {
    return NextResponse.json(
      { error: "রেজিস্ট্রেশন সম্পন্ন করতে আপনার Gmail / ইমেইলে পাঠানো ৬ ডিজিটের কোড যাচাই করুন।" },
      { status: 400 },
    );
  }

  try {
    const user = await createAccount({
      email: rawEmail,
      password: rawPassword || undefined,
      displayName: resolvedRole === UserRole.NGO ? profile.organizationName : fullName.trim(),
      phone,
      role: resolvedRole,
      profile,
      googleSub: usingGoogle && pendingGoogle ? pendingGoogle.sub : null,
      emailVerifiedAt: usingGoogle ? new Date() : null,
      avatarUrl: usingGoogle && pendingGoogle ? pendingGoogle.picture ?? null : null,
      emailVerificationToken: !usingGoogle && emailVerificationToken ? emailVerificationToken : undefined,
    });
    const response = await authenticatedResponse(user, true, 201, request);
    if (usingGoogle) clearGoogleTransientCookie(response, GOOGLE_PENDING_COOKIE);
    return response;
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "এই ইমেইল বা মোবাইল নম্বর দিয়ে ইতিমধ্যে অ্যাকাউন্ট তৈরি করা হয়েছে।" }, { status: 409 });
    }
    return NextResponse.json({ error: "অ্যাকাউন্ট তৈরি করা যায়নি। পরে চেষ্টা করুন।" }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ error: "User listing is available only through the administrator endpoint." }, { status: 403 });
}
