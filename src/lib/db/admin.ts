import { DEMO_EMAILS, isDemoAccount } from "@/lib/demo-data";
import { Prisma, type VerificationStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError, textField } from "@/lib/api";
import type { AuthAccount } from "@/lib/db/accounts";
import {
  verificationFileSelect,
  verificationFileDto,
} from "@/lib/db/verification-documents";
import { coordinates, approximateCoordinates } from "@/lib/locations";
import { savedDeliveryAddress } from "@/lib/db/locations";
import { refreshRequestProgress } from "@/lib/db/request-progress";

const roles = ["DONOR", "NGO", "VOLUNTEER"] as const;
const pending = ["PENDING", "NOT_SUBMITTED"] as const;
const active = [
  "RESERVED",
  "ASSIGNED",
  "PICKED_UP",
  "DELIVERED",
  "DISPUTED",
] as const;
const accountSelect = {
  id: true,
  email: true,
  displayName: true,
  phone: true,
  role: true,
  isActive: true,
  deletedAt: true,
  createdAt: true,
  donorProfile: {
    select: {
      organizationName: true,
      bfsaCertNumber: true,
      verificationDocument: { select: verificationFileSelect },
      verificationStatus: true,
      updatedAt: true,
    },
  },
  ngoProfile: {
    select: {
      organizationName: true,
      registrationNumber: true,
      summary: true,
      verificationDocName: true,
      verificationDocument: { select: verificationFileSelect },
      verificationStatus: true,
      updatedAt: true,
    },
  },
  volunteerProfile: {
    select: {
      transportMethod: true,
      serviceAreas: true,
      identityDocumentName: true,
      verificationDocument: { select: verificationFileSelect },
      verificationStatus: true,
      updatedAt: true,
    },
  },
  addresses: {
    select: { addressLine: true, city: true },
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
    take: 1,
  },
} satisfies Prisma.UserSelect;
function accountDto(
  row: Prisma.UserGetPayload<{ select: typeof accountSelect }>,
) {
  const profile = row.donorProfile || row.ngoProfile || row.volunteerProfile;
  const document =
    row.donorProfile?.verificationDocument ||
    row.ngoProfile?.verificationDocument ||
    row.volunteerProfile?.verificationDocument;
  return {
    document: document ? verificationFileDto(document) : null,
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    phone: row.phone,
    role: row.role,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    status: profile?.verificationStatus || "NOT_SUBMITTED",
    version: profile?.updatedAt.toISOString() || "",
    organization:
      row.donorProfile?.organizationName ||
      row.ngoProfile?.organizationName ||
      "",
    registrationNumber:
      row.ngoProfile?.registrationNumber ||
      row.donorProfile?.bfsaCertNumber ||
      "",
    documentName:
      document?.originalName ||
      row.ngoProfile?.verificationDocName ||
      row.volunteerProfile?.identityDocumentName ||
      "",
    summary: row.ngoProfile?.summary || "",
    serviceAreas: row.volunteerProfile?.serviceAreas || [],
    transport: row.volunteerProfile?.transportMethod || "",
    address: row.addresses[0]
      ? `${row.addresses[0].addressLine}, ${row.addresses[0].city}`
      : "",
  };
}
function statusWhere(status: string): Prisma.UserWhereInput {
  const values: VerificationStatus[] =
    status === "PENDING" ? [...pending] : [status as VerificationStatus];
  return {
    OR: [
      { donorProfile: { verificationStatus: { in: values } } },
      { ngoProfile: { verificationStatus: { in: values } } },
      { volunteerProfile: { verificationStatus: { in: values } } },
    ],
  };
}
const pendingWhere: Prisma.UserWhereInput = {
  role: { in: [...roles] },
  isActive: true,
  deletedAt: null,
  ...statusWhere("PENDING"),
};
export async function adminQueueCounts() {
  const [accounts, reports, support] = await prisma.$transaction([
    prisma.user.count({ where: pendingWhere }),
    prisma.incidentReport.count({ where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } } }),
    prisma.supportTicket.count({ where: { resolvedAt: null } }),
  ]);
  return { accounts, reports, support };
}

const rescueSelect = {
  id: true,
  status: true,
  routeStage: true,
  selfPickupById: true,
  dispatchRestartedAt: true,
  createdAt: true,
  updatedAt: true,
  reservedAt: true,
  assignedAt: true,
  pickedUpAt: true,
  deliveredAt: true,
  distributedAt: true,
  deliveryAddressSnapshot: true,
  donation: {
    select: {
      title: true,
      estimatedMeals: true,
      safePickupDeadline: true,
      windowEnd: true,
      approximateArea: true,
      publishedAt: true,
      cancellationReason: true,
      contactName: true,
      contactPhone: true,
      photos: { select: { id: true }, orderBy: { createdAt: "asc" }, take: 1 },
      pickupAddress: { select: { addressLine: true, city: true, latitude: true, longitude: true } },
      donor: {
        select: {
          organizationName: true,
          user: { select: { displayName: true, email: true } },
        },
      },
    },
  },
  ngo: { select: { organizationName: true, publicPhone: true } },
  volunteer: {
    select: { user: { select: { displayName: true, phone: true } } },
  },
  deliveryReceipt: { select: { distributionBlocked: true } },
} satisfies Prisma.ClaimSelect;
function rescueDto(
  row: Prisma.ClaimGetPayload<{ select: typeof rescueSelect }>,
) {
  const destination = savedDeliveryAddress(row.deliveryAddressSnapshot);
  return {
    id: row.id,
    status: row.status,
    routeStage: row.routeStage,
    selfPickup: Boolean(row.selfPickupById),
    dispatchSince: (row.dispatchRestartedAt ?? row.reservedAt).toISOString(),
    pickupArea: row.donation.approximateArea,
    pickupPoint: coordinates(row.donation.pickupAddress.latitude, row.donation.pickupAddress.longitude),
    deliveryPoint: destination?.coordinates,
    pickupEnd: row.donation.windowEnd.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    publishedAt: row.donation.publishedAt?.toISOString(),
    reservedAt: row.reservedAt.toISOString(),
    assignedAt: row.assignedAt?.toISOString(),
    pickedUpAt: row.pickedUpAt?.toISOString(),
    deliveredAt: row.deliveredAt?.toISOString(),
    distributedAt: row.distributedAt?.toISOString(),
    cancellationReason: row.status === "CANCELLED" ? row.donation.cancellationReason ?? undefined : undefined,
    createdAt: row.createdAt.toISOString(),
    title: row.donation.title,
    photoUrl: row.donation.photos[0] ? `/api/photos/${row.donation.photos[0].id}` : null,
    isDemo: isDemoAccount(row.donation.donor.user.email),
    meals: row.donation.estimatedMeals,
    deadline: row.donation.safePickupDeadline.toISOString(),
    distributionBlocked: Boolean(row.deliveryReceipt?.distributionBlocked),
    donor:
      row.donation.donor.organizationName ||
      row.donation.donor.user.displayName,
    pickupAddress: `${row.donation.pickupAddress.addressLine}, ${row.donation.pickupAddress.city}`,
    pickupContact: row.donation.contactName,
    pickupPhone: row.donation.contactPhone,
    ngo: row.ngo.organizationName,
    ngoPhone: row.ngo.publicPhone,
    deliveryAddress: destination?.addressLine || "",
    volunteer: row.volunteer?.user.displayName || "",
    volunteerPhone: row.volunteer?.user.phone || "",
  };
}
const reportSelect = {
  id: true,
  claimId: true,
  type: true,
  severity: true,
  status: true,
  description: true,
  evidenceUrls: true,
  blocksRescue: true,
  decision: true,
  createdAt: true,
  reportedByUser: { select: { displayName: true, role: true } },
  claim: {
    select: {
      donation: {
        select: {
          title: true,
          photos: { select: { id: true }, orderBy: { createdAt: "asc" }, take: 1 },
        },
      },
    },
  },
  reviews: {
    select: {
      id: true,
      actorLabel: true,
      note: true,
      status: true,
      decision: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
    take: 20,
  },
} satisfies Prisma.IncidentReportSelect;
function reportDto(
  row: Prisma.IncidentReportGetPayload<{ select: typeof reportSelect }>,
) {
  return {
    id: row.id,
    claimId: row.claimId,
    type: row.type,
    severity: row.severity,
    status: row.status,
    description: row.description,
    evidenceUrls: row.evidenceUrls,
    blocksRescue: row.blocksRescue,
    decision: row.decision,
    createdAt: row.createdAt.toISOString(),
    title: row.claim.donation.title,
    photoUrl: row.claim.donation.photos[0] ? `/api/photos/${row.claim.donation.photos[0].id}` : null,
    reporter: row.reportedByUser.displayName,
    reporterRole: row.reportedByUser.role,
    reviews: row.reviews.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}
function filters(
  params: URLSearchParams,
  statuses: string[],
  defaultStatus: string,
) {
  const q = (params.get("q") || "").trim();
  const status = params.get("status") || defaultStatus;
  const page = params.get("page") || "1";
  const rawPageSize = params.get("pageSize");
  const parsedSize = rawPageSize ? Number(rawPageSize) : 20;
  if (
    q.length > 120 ||
    !statuses.includes(status) ||
    !/^[1-9]\d{0,5}$/.test(page) ||
    !Number.isInteger(parsedSize) ||
    parsedSize < 1 ||
    parsedSize > 500
  )
    throw new ApiError(422, "Check the search filters.");
  return { q, status, page: Number(page), pageSize: parsedSize };
}
export async function adminAccounts(params: URLSearchParams) {
  const { q, status, page, pageSize } = filters(
    params,
    ["ALL", "PENDING", "VERIFIED", "REJECTED"],
    "PENDING",
  );
  const role = params.get("role") || "ALL";
  if (role !== "ALL" && !(roles as readonly string[]).includes(role))
    throw new ApiError(422, "Check the search filters.");
  const where: Prisma.UserWhereInput = {
    role: {
      in: role === "ALL" ? [...roles] : [role as (typeof roles)[number]],
    },
    deletedAt: null,
    ...(status !== "ALL" ? { isActive: true, ...statusWhere(status) } : {}),
    ...(q
      ? {
          AND: [
            {
              OR: [
                { displayName: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
                {
                  ngoProfile: {
                    organizationName: { contains: q, mode: "insensitive" },
                  },
                },
                {
                  donorProfile: {
                    organizationName: { contains: q, mode: "insensitive" },
                  },
                },
              ],
            },
          ],
        }
      : {}),
  };
  const sortDir = params.get("sort") === "oldest" ? "asc" : "desc";
  const [total, rows, statusCounts] = await prisma.$transaction(
    [
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        select: accountSelect,
        orderBy: [{ createdAt: sortDir }, { id: sortDir }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.user.count({ where: pendingWhere }),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  return { items: rows.map(accountDto), total, page, pageSize, pendingCount: statusCounts };
}
export async function adminAccount(id: string) {
  const row = await prisma.user.findFirst({
    where: { id, role: { in: [...roles] } },
    select: accountSelect,
  });
  if (!row) throw new ApiError(404, "Account not found.");
  const reviews = await prisma.accountReview.findMany({
    where: { targetUserId: id },
    select: {
      id: true,
      actorLabel: true,
      status: true,
      note: true,
      createdAt: true,
      verificationDocument: { select: verificationFileSelect },
    },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return {
    account: accountDto(row),
    reviews: reviews.map(({ verificationDocument, ...r }) => ({
      ...r,
      document: verificationDocument
        ? verificationFileDto(verificationDocument)
        : null,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}
export async function reviewAccount(
  input: Record<string, unknown>,
  actor: AuthAccount,
) {
  if (actor.role !== "ADMIN") throw new ApiError(403, "Access denied.");
  const id = textField(input.id, "account id", 160);
  const note = textField(input.note, "review note", 1000);
  const key = textField(input.submissionKey, "submission key", 100);
  const version = textField(input.expectedUpdatedAt, "account version", 40);
  if (note.length < 12)
    throw new ApiError(422, "Add a review note of at least 12 characters.");
  if (
    !/^[a-zA-Z0-9_-]{16,100}$/.test(key) ||
    !Number.isFinite(Date.parse(version))
  )
    throw new ApiError(422, "Check the review details.");
  if (input.action !== "APPROVE" && input.action !== "REJECT")
    throw new ApiError(422, "Choose a review decision.");
  const status = input.action === "APPROVE" ? "VERIFIED" : "REJECTED";
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${id} FOR UPDATE`;
    const previous = await tx.accountReview.findUnique({
      where: { submissionKey: key },
    });
    if (previous) {
      if (
        previous.targetUserId !== id ||
        previous.actorUserId !== actor.id ||
        previous.note !== note ||
        previous.status !== status ||
        previous.previousUpdatedAt.toISOString() !== version ||
        (input.documentId !== undefined &&
          previous.verificationDocumentId !== input.documentId)
      )
        throw new ApiError(
          409,
          "This submission key was already used for different review details.",
        );
      return { id, status, repeated: true };
    }
    const row = await tx.user.findUnique({
      where: { id },
      select: accountSelect,
    });
    if (
      !row ||
      !row.isActive || row.deletedAt ||
      !(roles as readonly string[]).includes(row.role)
    )
      throw new ApiError(404, "Active account not found.");
    const profile = row.donorProfile || row.ngoProfile || row.volunteerProfile;
    if (!profile)
      throw new ApiError(422, "This account has no verification profile.");
    if (
      profile.updatedAt.toISOString() !== version ||
      profile.verificationStatus === "VERIFIED" ||
      profile.verificationStatus === status
    )
      throw new ApiError(
        409,
        "This account changed. Reload its details before reviewing.",
      );
    const document =
      row.donorProfile?.verificationDocument ||
      row.ngoProfile?.verificationDocument ||
      row.volunteerProfile?.verificationDocument;
    if (
      status === "VERIFIED" &&
      (row.role === "NGO" || row.role === "VOLUNTEER") &&
      !document
    )
      throw new ApiError(
        422,
        "A verification document is required before approving this account.",
      );
    if (
      (input.documentId !== undefined && input.documentId !== document?.id) ||
      (status === "VERIFIED" && document && input.documentId !== document.id)
    )
      throw new ApiError(
        409,
        "The document changed. Reload the account before reviewing.",
      );
    const where = {
      userId: id,
      updatedAt: new Date(version),
      verificationStatus: profile.verificationStatus,
    };
    const data = { verificationStatus: status as VerificationStatus };
    const changed =
      row.role === "DONOR"
        ? await tx.donorProfile.updateMany({ where, data })
        : row.role === "NGO"
          ? await tx.nGOProfile.updateMany({ where, data })
          : await tx.volunteerProfile.updateMany({ where, data: { ...data, dutyVersion: { increment: 1 }, ...(status === "REJECTED" ? { isOnDuty: false, dutyStartedAt: null } : {}) } });
    if (changed.count !== 1)
      throw new ApiError(
        409,
        "This account changed. Reload its details before reviewing.",
      );
    await tx.accountReview.create({
      data: {
        targetUserId: id,
        verificationDocumentId: document?.id,
        actorUserId: actor.id,
        actorLabel: actor.displayName,
        previousStatus: profile.verificationStatus,
        status,
        note,
        submissionKey: key,
        previousUpdatedAt: new Date(version),
      },
    });
    await tx.notification.create({
      data: {
        userId: id,
        type: "SYSTEM",
        title: "Account verification updated",
        message: `${status}. ${note}`,
        href:
          row.role === "DONOR"
            ? "/donor/profile"
            : row.role === "NGO"
              ? "/ngo/verification"
              : "/volunteer/id-card",
      },
    });
    return { id, status, repeated: false };
  });
}
export async function adminRescueDetail(id: string) {
  const row = await prisma.claim.findUnique({ where: { id }, select: rescueSelect });
  if (!row) throw new ApiError(404, "Rescue not found.");
  return rescueDto(row);
}

export async function adminRescues(params: URLSearchParams) {
  const { q, status, page, pageSize } = filters(
    params,
    ["ALL", "ACTIVE", ...active, "DISTRIBUTED", "CANCELLED", "EXPIRED"],
    "ACTIVE",
  );
  const where: Prisma.ClaimWhereInput = {
    ...(status === "ACTIVE"
      ? { status: { in: [...active] } }
      : status !== "ALL"
        ? { status: status as (typeof active)[number] }
        : {}),
    ...(q
      ? {
          OR: [
            { donation: { title: { contains: q, mode: "insensitive" } } },
            { ngo: { organizationName: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const [total, rows, unclaimed] = await prisma.$transaction(
    [
      prisma.claim.count({ where }),
      prisma.claim.findMany({
        where,
        select: rescueSelect,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.donation.findMany({
        where: { status:"AVAILABLE", ...(q ? {title:{contains:q,mode:"insensitive"}} : {}) },
        orderBy: [{windowEnd:"asc"}, {safePickupDeadline:"asc"}, {id:"asc"}],
        select: {id:true,title:true,approximateArea:true,estimatedMeals:true,windowEnd:true,safePickupDeadline:true,photos:{select:{id:true},orderBy:{createdAt:"asc"},take:1},pickupAddress:{select:{latitude:true,longitude:true}}},
        take: status==="ACTIVE" && page===1 && params.get("board")==="1" ? 12 : 0,
      }),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  return { items: rows.map(rescueDto), total, page, pageSize,
    ...(params.get("board")==="1" ? { waiting: unclaimed.map(row=>{
      const pin = coordinates(row.pickupAddress.latitude, row.pickupAddress.longitude);
      return {pickupPoint:pin && approximateCoordinates(pin),
      id:row.id,title:row.title,area:row.approximateArea,meals:row.estimatedMeals,
      photoUrl:row.photos[0]?`/api/photos/${row.photos[0].id}`:null,
      cutoff: Math.min(+row.windowEnd,+row.safePickupDeadline)
    };}) } : {}),
  };
}
export async function discardRescue(
  input: Record<string, unknown>,
  actor: AuthAccount,
) {
  if (actor.role !== "ADMIN") throw new ApiError(403, "Access denied.");
  const id = textField(input.id, "rescue id", 160);
  const note = textField(input.note, "reason note", 1000);
  if (note.length < 12)
    throw new ApiError(422, "Add a closure note of at least 12 characters.");
  return prisma.$transaction(async (tx) => {
    const existing = await tx.claim.findUnique({
      where: { id },
      select: { id: true, donationId: true },
    });
    if (!existing) throw new ApiError(404, "Rescue claim not found.");
    await tx.$queryRaw`SELECT id FROM donations WHERE id = ${existing.donationId} FOR UPDATE`;
    const claim = await tx.claim.findUniqueOrThrow({
      where: { id },
      include: {
        donation: { include: { donor: true } },
        ngo: true,
        volunteer: true,
        deliveryReceipt: true,
        distributionRecord: true,
        foodRequest: true,
      },
    });
    if (
      ["CANCELLED", "EXPIRED", "DISTRIBUTED"].includes(claim.status) ||
      claim.distributionRecord
    )
      throw new ApiError(409, "This rescue is already closed.");
    const now = new Date();
    const expired =
      claim.donation.safePickupDeadline.getTime() <= now.getTime() ||
      (["RESERVED", "ASSIGNED"].includes(claim.status) &&
        claim.donation.windowEnd.getTime() <= now.getTime());
    const blocked = Boolean(claim.deliveryReceipt?.distributionBlocked);
    if (!expired && !blocked && claim.status !== "DISPUTED")
      throw new ApiError(
        409,
        "Only expired, damaged-receipt, or held rescues can be closed directly.",
      );
    if (
      (claim.status === "DELIVERED" ||
        (claim.status === "DISPUTED" && claim.incidentHoldStatus === "DELIVERED")) &&
      claim.volunteerProfileId &&
      claim.volunteer
    ) {
      await tx.volunteerProfile.update({
        where: { id: claim.volunteerProfileId },
        data: {
          completedRescues: Math.max(0, claim.volunteer.completedRescues - 1),
        },
      });
    }
    const openReports = await tx.incidentReport.findMany({
      where: { claimId: id, status: { in: ["SUBMITTED", "UNDER_REVIEW"] } },
      select: { id: true },
    });
    if (openReports.length) {
      await tx.incidentReport.updateMany({
        where: { id: { in: openReports.map((r) => r.id) } },
        data: { status: "RESOLVED", decision: "REJECT_FOOD", resolvedAt: now },
      });
      await tx.incidentReview.createMany({
        data: openReports.map((r) => ({
          incidentId: r.id,
          actorUserId: actor.id,
          actorLabel: actor.displayName,
          status: "RESOLVED",
          decision: "REJECT_FOOD",
          note,
        })),
      });
    }
    await tx.claim.update({
      where: { id },
      data: { status: "CANCELLED", incidentHoldStatus: null },
    });
    await tx.handoverChallenge.updateMany({
      where: { claimId: id, consumedAt: null },
      data: { expiresAt: now },
    });
    await tx.donation.update({
      where: { id: claim.donationId },
      data: {
        status: "CANCELLED",
        cancelledAt: now,
        cancellationReason: `Admin closed ${blocked ? "damaged" : "expired"} rescue: ${note}`,
      },
    });
    if (claim.foodRequestId)
      await refreshRequestProgress(tx, claim.foodRequestId);
    const recipients = [
      { userId: claim.donation.donor.userId, href: `/donor/donations/${claim.donationId}` },
      { userId: claim.ngo.userId, href: `/ngo/claims/${id}` },
      ...(claim.volunteer
        ? [{ userId: claim.volunteer.userId, href: `/volunteer/missions/${id}` }]
        : []),
    ];
    await tx.notification.createMany({
      data: recipients.map((target) => ({
        userId: target.userId,
        type: "SYSTEM",
        title: "Unsafe or expired rescue closed",
        message: `${claim.donation.title}: ${note}`,
        href: target.href,
      })),
    });
    return { id, status: "CANCELLED" as const, title: claim.donation.title };
  });
}
export async function adminReport(id: string) {
  const row = await prisma.incidentReport.findUnique({
    where: { id },
    select: reportSelect,
  });
  if (!row) throw new ApiError(404, "Report not found.");
  return reportDto(row);
}
export async function adminReports(params: URLSearchParams) {
  const { q, status, page, pageSize } = filters(
    params,
    ["ALL", "OPEN", "SUBMITTED", "UNDER_REVIEW", "RESOLVED", "CLOSED"],
    "OPEN",
  );
  const where: Prisma.IncidentReportWhereInput = {
    ...(status === "OPEN"
      ? { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } }
      : status !== "ALL"
        ? { status: status as "SUBMITTED" }
        : {}),
    ...(q
      ? {
          OR: [
            { description: { contains: q, mode: "insensitive" } },
            {
              claim: {
                donation: { title: { contains: q, mode: "insensitive" } },
              },
            },
          ],
        }
      : {}),
  };
  const [total, rows] = await prisma.$transaction(
    [
      prisma.incidentReport.count({ where }),
      prisma.incidentReport.findMany({
        where,
        select: reportSelect,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  return { items: rows.map(reportDto), total, page, pageSize };
}
const DHAKA_ZONES = [
  "Dhanmondi 27",
  "Dhanmondi",
  "Mirpur 10",
  "Mirpur 12",
  "Mirpur 1",
  "Mirpur",
  "Bashundhara",
  "Mohammadpur",
  "Aftabnagar",
  "Kallyanpur",
  "Cantonment",
  "Shahbagh",
  "Jatrabari",
  "Banashree",
  "Baridhara",
  "Malibagh",
  "Moghbazar",
  "Agargaon",
  "Motijheel",
  "Farmgate",
  "Tejgaon",
  "Khilgaon",
  "Rampura",
  "Old Dhaka",
  "Lalbagh",
  "Azimpur",
  "Shyamoli",
  "Gulshan",
  "Banani",
  "Uttara",
  "Paltan",
  "Adabor",
  "Niketan",
  "Badda",
  "Wari",
] as const;

function normalizeZoneName(raw: string) {
  const parts = (raw || "")
    .split(",")
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter(
      (part) =>
        part && !/^(dhaka(\s+metro)?|bangladesh|bd|\d{4})$/i.test(part),
    );
  const foldedSource = raw.toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " ");
  for (const canonical of DHAKA_ZONES) {
    if (foldedSource.includes(canonical.toLowerCase())) {
      return { key: canonical.toLowerCase(), label: canonical };
    }
  }
  const preferred =
    parts.find(
      (part) =>
        !/^(house|h|road|rd|plot|flat|apt|sector|sec|block|lane)\b/i.test(
          part,
        ),
    ) || parts[0];
  const label = (preferred || "Dhaka Metro")
    .replace(/\s*-\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return { key: label.toLowerCase(), label };
}

const REPORT_SEVERITY_RANK: Record<string, number> = {
  URGENT: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

const RESCUE_STATUS_RANK: Record<string, number> = {
  DISPUTED: 0,
  RESERVED: 1,
  ASSIGNED: 2,
  PICKED_UP: 3,
  DELIVERED: 4,
};

export async function adminOverview() {
  const trendSince = new Date(Date.now() - 7 * 86_400_000);
  const dhakaOffsetMs = 6 * 3_600_000;
  const dhakaTodayStart = new Date(
    Math.floor((Date.now() + dhakaOffsetMs) / 86_400_000) * 86_400_000 - dhakaOffsetMs,
  );
  return prisma.$transaction(
    async (tx) => {
      const [
        pendingAccounts,
        openRescues,
        openReports,
        distributed,
        distributedToday,
        pendingCandidateRows,
        activeRescueRows,
        openReportRows,
        accountActivity,
        reportActivity,
        accessActivity,
        totalPosted,
        totalClaimed,
        totalPickedUp,
        totalDistributed,
        zoneDonations,
        zoneRequests,
        recentPostedRows,
        recentDistributedRows,
        latestFood,
        waiting,
      ] = await Promise.all([
        tx.user.count({ where: pendingWhere }),
        tx.claim.count({ where: { status: { in: [...active] } } }),
        tx.incidentReport.count({
          where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } },
        }),
        tx.distributionRecord.aggregate({ _sum: { mealsDistributed: true } }),
        tx.distributionRecord.aggregate({
          where: { distributedAt: { gte: dhakaTodayStart } },
          _sum: { mealsDistributed: true },
        }),
        tx.user.findMany({
          where: pendingWhere,
          select: accountSelect,
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          take: 40,
        }),
        tx.claim.findMany({
          where: { status: { in: [...active] } },
          select: rescueSelect,
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          take: 40,
        }),
        tx.incidentReport.findMany({
          where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } },
          select: reportSelect,
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          take: 40,
        }),
        tx.accountReview.findMany({
          select: {
            id: true,
            actorLabel: true,
            status: true,
            createdAt: true,
            target: { select: { displayName: true } },
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 8,
        }),
        tx.incidentReview.findMany({
          select: {
            id: true,
            actorLabel: true,
            status: true,
            decision: true,
            createdAt: true,
            incident: {
              select: {
                claimId: true,
                claim: {
    select: {
      donation: {
        select: {
          title: true,
          photos: { select: { id: true }, orderBy: { createdAt: "asc" }, take: 1 },
        },
      },
    },
  },
              },
            },
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 15,
        }),
        tx.userAccessAudit.findMany({
          select: {
            id: true,
            actorLabel: true,
            action: true,
            createdAt: true,
            target: { select: { displayName: true } },
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 8,
        }),
        tx.donation.count({ where: { status: { not: "DRAFT" } } }),
        tx.donation.count({
          where: {
            status: { notIn: ["DRAFT", "PUBLISHED", "AVAILABLE"] },
            claims: { some: {} },
          },
        }),
        tx.donation.count({
          where: {
            status: { notIn: ["DRAFT", "PUBLISHED", "AVAILABLE"] },
            claims: {
              some: {
                OR: [
                  { pickedUpAt: { not: null } },
                  { status: { in: ["PICKED_UP", "DELIVERED", "DISTRIBUTED"] } },
                  {
                    status: "DISPUTED",
                    incidentHoldStatus: { in: ["PICKED_UP", "DELIVERED"] },
                  },
                ],
              },
            },
          },
        }),
        tx.donation.count({
          where: {
            status: "DISTRIBUTED",
            claims: { some: { status: "DISTRIBUTED" } },
          },
        }),
        tx.donation.findMany({
          where: { status: { notIn: ["DRAFT", "CANCELLED"] } },
          select: { approximateArea: true, estimatedMeals: true, status: true },
          orderBy: { createdAt: "desc" },
          take: 2000,
        }),
        tx.foodRequest.findMany({
          where: { status: { notIn: ["DRAFT", "CANCELLED"] } },
          select: { deliveryArea: true, mealsNeeded: true },
          orderBy: { createdAt: "desc" },
          take: 2000,
        }),
        tx.donation.findMany({
          where: {
            status: { notIn: ["DRAFT", "CANCELLED"] },
            createdAt: { gte: trendSince },
          },
          select: { createdAt: true, estimatedMeals: true },
        }),
        tx.distributionRecord.findMany({
          where: { distributedAt: { gte: trendSince } },
          select: { distributedAt: true, mealsDistributed: true },
        }),
        tx.donation.findMany({
          where:{status:{not:"DRAFT"}}, orderBy:{updatedAt:"desc"}, take:4,
          select:{id:true,title:true,status:true,updatedAt:true},
        }),
        tx.donation.findMany({
          where:{status:"AVAILABLE", OR:[{windowEnd:{lte:new Date(Date.now()+3600000)}},{safePickupDeadline:{lte:new Date(Date.now()+3600000)}},{publishedAt:{lte:new Date(Date.now()-3600000)}}]},
          orderBy:{windowEnd:"asc"},take:4,select:{id:true,title:true,approximateArea:true,publishedAt:true,createdAt:true,windowEnd:true,safePickupDeadline:true},
        }),
      ]);
      const zoneMap = new Map<
        string,
        { zone: string; surplusMeals: number; demandMeals: number; batches: number }
      >();
      for (const d of zoneDonations) {
        const { key, label } = normalizeZoneName(d.approximateArea);
        const cur = zoneMap.get(key) ?? {
          zone: label,
          surplusMeals: 0,
          demandMeals: 0,
          batches: 0,
        };
        cur.surplusMeals += d.estimatedMeals;
        cur.batches += 1;
        zoneMap.set(key, cur);
      }
      for (const req of zoneRequests) {
        const { key, label } = normalizeZoneName(req.deliveryArea);
        const cur = zoneMap.get(key) ?? {
          zone: label,
          surplusMeals: 0,
          demandMeals: 0,
          batches: 0,
        };
        cur.demandMeals += req.mealsNeeded;
        zoneMap.set(key, cur);
      }
      const zones = [...zoneMap.values()]
        .sort(
          (a, b) =>
            b.surplusMeals +
              b.demandMeals -
              (a.surplusMeals + a.demandMeals) ||
            b.demandMeals - a.demandMeals ||
            a.zone.localeCompare(b.zone),
        )
        .slice(0, 5);
      const accounts = pendingCandidateRows
        .map(accountDto)
        .sort((a, b) => {
          const rankA = a.status === "PENDING" ? 0 : 1;
          const rankB = b.status === "PENDING" ? 0 : 1;
          return (
            rankA - rankB ||
            a.createdAt.localeCompare(b.createdAt) ||
            a.id.localeCompare(b.id)
          );
        })
        .slice(0, 4);
      const rescues = activeRescueRows
        .map(rescueDto)
        .sort((a, b) => {
          const holdA = a.status === "DISPUTED" || a.distributionBlocked ? 0 : 1;
          const holdB = b.status === "DISPUTED" || b.distributionBlocked ? 0 : 1;
          if (holdA !== holdB) return holdA - holdB;
          const rankA = RESCUE_STATUS_RANK[a.status] ?? 9;
          const rankB = RESCUE_STATUS_RANK[b.status] ?? 9;
          return (
            rankA - rankB ||
            a.deadline.localeCompare(b.deadline) ||
            b.createdAt.localeCompare(a.createdAt)
          );
        })
        .slice(0, 4);
      const reports = openReportRows
        .map(reportDto)
        .sort((a, b) => {
          const blockDiff = Number(b.blocksRescue) - Number(a.blocksRescue);
          if (blockDiff !== 0) return blockDiff;
          const sevDiff =
            (REPORT_SEVERITY_RANK[a.severity] ?? 9) -
            (REPORT_SEVERITY_RANK[b.severity] ?? 9);
          if (sevDiff !== 0) return sevDiff;
          const statusDiff =
            (a.status === "SUBMITTED" ? 0 : 1) -
            (b.status === "SUBMITTED" ? 0 : 1);
          return (
            statusDiff ||
            a.createdAt.localeCompare(b.createdAt) ||
            a.id.localeCompare(b.id)
          );
        })
        .slice(0, 4);
      const seenIncidentBatch = new Map<string, number>();
      const dedupedReportActivity: Array<{
        id: string;
        actor: string;
        subject: string;
        action: string;
        createdAt: string;
      }> = [];
      for (const r of reportActivity) {
        const action = r.decision || r.status;
        const ts = r.createdAt.getTime();
        const batchKey = `${r.incident.claimId}:${r.actorLabel}:${action}`;
        const prevTs = seenIncidentBatch.get(batchKey);
        if (prevTs !== undefined && Math.abs(prevTs - ts) <= 5000) continue;
        seenIncidentBatch.set(batchKey, ts);
        dedupedReportActivity.push({
          id: r.id,
          actor: r.actorLabel,
          subject: r.incident.claim.donation.title,
          action,
          createdAt: r.createdAt.toISOString(),
        });
      }
      const activity = [
        ...accountActivity.map((r) => ({
          id: r.id,
          actor: r.actorLabel,
          subject: r.target.displayName,
          action: r.status,
          createdAt: r.createdAt.toISOString(),
        })),
        ...dedupedReportActivity,
        ...accessActivity.map((r) => ({
          id: r.id,
          actor: r.actorLabel,
          subject: r.target.displayName,
          action: r.action,
          createdAt: r.createdAt.toISOString(),
        })),
      ]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 5);
      const demoRecords = await tx.donation.count({ where: { donor: { user: { email: { in: [...DEMO_EMAILS] } } } } });
      const dhakaDayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" });
      const dhakaDayLabel = new Intl.DateTimeFormat("en-BD", {
        timeZone: "Asia/Dhaka",
        month: "short",
        day: "numeric",
      });
      const dailyBuckets = Array.from({ length: 7 }, (_, idx) => {
        const dayDate = new Date(Date.now() - (6 - idx) * 86_400_000);
        return {
          key: dhakaDayKey.format(dayDate),
          label: dhakaDayLabel.format(dayDate),
          postedMeals: 0,
          distributedMeals: 0,
        };
      });
      const dailyByKey = new Map(dailyBuckets.map((b) => [b.key, b]));
      for (const d of recentPostedRows) {
        const bucket = dailyByKey.get(dhakaDayKey.format(d.createdAt));
        if (bucket) bucket.postedMeals += d.estimatedMeals;
      }
      for (const dist of recentDistributedRows) {
        const bucket = dailyByKey.get(dhakaDayKey.format(dist.distributedAt));
        if (bucket) bucket.distributedMeals += dist.mealsDistributed;
      }
      const dailyTrend = dailyBuckets.map(({ label, postedMeals, distributedMeals }) => ({
        label,
        postedMeals,
        distributedMeals,
      }));
      return {
        demoRecords,
        pendingAccounts,
        openRescues,
        openReports,
        mealsDistributed: distributed._sum.mealsDistributed || 0,
        mealsToday: distributedToday._sum.mealsDistributed || 0,
        funnel: {
          posted: totalPosted,
          claimed: totalClaimed,
          pickedUp: totalPickedUp,
          distributed: totalDistributed,
        },
        dailyTrend,
        latestFood:latestFood.map(item=>({...item,updatedAt:item.updatedAt.toISOString()})),
        waiting:waiting.map(item=>({id:item.id,title:item.title,area:item.approximateArea,since:(item.publishedAt??item.createdAt).toISOString(),cutoff:Math.min(+item.windowEnd,+item.safePickupDeadline)})),
        attentionRescues:activeRescueRows.filter(row=>row.status==="RESERVED"||row.status==="ASSIGNED").map(rescueDto),
        zones,
        accounts,
        rescues,
        reports,
        activity,
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
export type AdminAccount = ReturnType<typeof accountDto>;
export type AdminRescue = ReturnType<typeof rescueDto>;
export type AdminReport = ReturnType<typeof reportDto>;
export type AdminOverview = Awaited<ReturnType<typeof adminOverview>>;
export type AdminAccountDetail = Awaited<ReturnType<typeof adminAccount>>;
export type AdminPage<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};
