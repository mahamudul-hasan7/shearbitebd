import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { dataFile, writeJsonFile } from "@/lib/db/json-file";
import { UserRole } from "@/lib/constants/roles";
import type { Coordinates } from "@/types/domain";

export interface DBUser {
  id: string;
  email: string;
  password?: string;
  displayName: string;
  role: UserRole;
  phone?: string;
  createdAt: string;
  profile?: {
    organizationName?: string;
    donorType?: string;
    registrationNumber?: string;
    serviceAreas?: string[];
    capacityMealsPerDay?: number;
    transportMethod?: string;
    address?: string;
    coordinates?: Coordinates | null;
    bfsaCertNumber?: string;
    studentId?: string;
    city?: string;
    beneficiaryType?: string;
    availability?: string;
    notes?: string;
  };
}

export interface DBNotification {
  id: string;
  userId?: string;
  role?: string;
  type: string;
  title: string;
  message: string;
  href: string;
  read: boolean;
  createdAt: string;
}

export interface DBDonation {
  id: string;
  donorId?: string;
  donorName: string;
  donorEmail?: string;
  title: string;
  description: string;
  category: string;
  quantity: number;
  quantityUnit: string;
  estimatedMeals: number;
  status: string;
  preparationTime: string;
  safePickupDeadline: string;
  pickupWindowStart: string;
  pickupWindowEnd: string;
  approximateArea?: string;
  addressLine?: string;
  contactPerson?: string;
  contactPhone?: string;
  specialInstructions?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DBClaim {
  id: string;
  donationId: string;
  donationTitle?: string;
  ngoId: string;
  ngoName: string;
  ngoEmail?: string;
  volunteerId?: string;
  volunteerName?: string;
  status: string;
  matchScore: number;
  pickupOtp?: string;
  dropoffOtp?: string;
  claimedAt: string;
  assignedAt?: string;
  pickedUpAt?: string;
  deliveredAt?: string;
  updatedAt: string;
}

export interface DBDocuments {
  users: DBUser[];
  donations: DBDonation[];
  claims: DBClaim[];
  notifications: DBNotification[];
}

const DB_FILE = dataFile("db.json");

const SEED_USERS: DBUser[] = [
  {
    id: "usr_donor_001",
    email: "donor@sharebite.demo",
    password: "Demo1234",
    displayName: "UIU Central Cafeteria",
    role: UserRole.DONOR,
    phone: "01711000001",
    createdAt: new Date().toISOString(),
    profile: {
      organizationName: "United International University Cafeteria",
      donorType: "CAFETERIA",
      address: "United City, Madani Avenue, Badda, Dhaka 1212",
      bfsaCertNumber: "BFSA-2026-UIU-09",
    },
  },
  {
    id: "usr_ngo_001",
    email: "ngo@sharebite.demo",
    password: "Demo1234",
    displayName: "Hope & Mastul Foundation",
    role: UserRole.NGO,
    phone: "01711000002",
    createdAt: new Date().toISOString(),
    profile: {
      organizationName: "Mastul Foundation (Madani Branch)",
      registrationNumber: "NGO-AB-2024-912",
      capacityMealsPerDay: 250,
      serviceAreas: ["Madani Avenue", "Badda", "Natun Bazar", "Vatara"],
      address: "Road 14, Block C, Badda, Dhaka",
    },
  },
  {
    id: "usr_volunteer_001",
    email: "volunteer@sharebite.demo",
    password: "Demo1234",
    displayName: "Mahamud Hasan (Rider)",
    role: UserRole.VOLUNTEER,
    phone: "01711000003",
    createdAt: new Date().toISOString(),
    profile: {
      transportMethod: "BICYCLE",
      serviceAreas: ["UIU Campus", "Madani Avenue", "100 Feet Road"],
      studentId: "0112330182",
    },
  },
];

const SEED_NOTIFICATIONS: DBNotification[] = [
  {
    id: "notif_seed_001",
    role: "DONOR",
    type: "SYSTEM",
    title: "স্বাগতম! আপনার ফুড ডোনার পোর্টাল সক্রিয়",
    message: "ক্যাফেটেরিয়ার উদ্বৃত্ত খাবার নষ্ট না করে মাত্র ৬০ সেকেন্ডে পোস্ট করে আশেপাশের এতিমখানা ও চ্যারিটিতে পৌঁছে দিন।",
    href: "/donor/donations/new",
    read: false,
    createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  },
  {
    id: "notif_seed_002",
    role: "NGO",
    type: "NEARBY_DONATION",
    title: "লাইভ রাডার অ্যালার্ট সক্রিয় রয়েছে",
    message: "মাদানী এভিনিউ ও বাড্ডা জোনের নতুন উদ্বৃত্ত খাবারের ব্যাচ সরাসরি আপনার ম্যাপে প্রদর্শিত হবে।",
    href: "/ngo/discover/map",
    read: false,
    createdAt: new Date(Date.now() - 12 * 60_000).toISOString(),
  },
  {
    id: "notif_seed_003",
    role: "VOLUNTEER",
    type: "VOLUNTEER",
    title: "ভলান্টিয়ার রাইডার স্কোয়াডে স্বাগতম",
    message: "আপনার ১৫ মিনিটের সাইক্লিং করিডোরে যেকোনো খাদ্য উদ্ধার রিকোয়েস্টে লাইভ ডিসপ্যাচ অ্যালার্ট পাবেন।",
    href: "/volunteer/dispatches",
    read: false,
    createdAt: new Date(Date.now() - 20 * 60_000).toISOString(),
  },
];

function ensureDbFile(): DBDocuments {
  if (!fs.existsSync(DB_FILE)) {
    const initialDb: DBDocuments = {
      users: SEED_USERS,
      donations: [],
      claims: [],
      notifications: SEED_NOTIFICATIONS,
    };
    writeJsonFile(DB_FILE, initialDb);
    return initialDb;
  }

  const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8")) as DBDocuments;
  if (!parsed || ![parsed.users, parsed.donations, parsed.claims, parsed.notifications].every(Array.isArray)) {
    throw new Error("Invalid account storage. Restore the data file before continuing.");
  }
  return parsed;
}

function saveDb(data: DBDocuments) {
  writeJsonFile(DB_FILE, data);
}

export const db = {
  users: {
    findMany(filterRole?: UserRole): DBUser[] {
      const dbData = ensureDbFile();
      if (!filterRole) return dbData.users;
      return dbData.users.filter((u) => u.role === filterRole);
    },

    findByEmail(email: string): DBUser | undefined {
      return ensureDbFile().users.find((user) => user.email.toLowerCase() === email.trim().toLowerCase());
    },

    findByEmailOrPhone(query: string): DBUser | undefined {
      const dbData = ensureDbFile();
      const raw = (query || "").trim();
      if (!raw) return undefined;
      const clean = raw.toLowerCase();
      const normalizePhone = (value: string) => value.replace(/[\s()-]/g, "").replace(/^(?:\+?880)/, "0");
      const phone = normalizePhone(raw);

      return dbData.users.find((u) => {
        // 1. Exact email match
        if (u.email.toLowerCase() === clean) return true;
        return /^01[3-9]\d{8}$/.test(phone) && Boolean(u.phone) && normalizePhone(u.phone!) === phone;
      });
    },

    findById(id: string): DBUser | undefined {
      const dbData = ensureDbFile();
      return dbData.users.find((u) => u.id === id);
    },

    create(input: {
      email: string;
      password: string;
      displayName: string;
      role: UserRole;
      phone?: string;
      profile?: DBUser["profile"];
    }): DBUser {
      const dbData = ensureDbFile();
      const cleanEmail = input.email.trim().toLowerCase();

      const existing = dbData.users.find((u) => u.email.toLowerCase() === cleanEmail);
      if (existing) {
        throw new Error("এই ইমেইল দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট তৈরি করা হয়েছে।");
      }
      if (!input.password) throw new Error("Password is required.");
      const normalizePhone = (value: string) => value.replace(/[\s()-]/g, "").replace(/^(?:\+?880)/, "0");
      if (input.phone && dbData.users.some((u) => u.phone && normalizePhone(u.phone) === normalizePhone(input.phone!))) {
        throw new Error("এই মোবাইল নম্বর দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট তৈরি করা হয়েছে।");
      }

      const rolePrefix = input.role.toLowerCase();
      const newUser: DBUser = {
        id: `usr_${rolePrefix}_${randomUUID()}`,
        email: cleanEmail,
        password: input.password,
        displayName: input.displayName.trim(),
        role: input.role,
        phone: input.phone?.trim(),
        createdAt: new Date().toISOString(),
        profile: input.profile,
      };

      dbData.users.push(newUser);
      saveDb(dbData);
      return newUser;
    },
  },

  donations: {
    findMany(filters?: { donorEmail?: string; status?: string }): DBDonation[] {
      const dbData = ensureDbFile();
      let list = dbData.donations || [];
      if (filters?.donorEmail) {
        list = list.filter((d) => d.donorEmail?.toLowerCase() === filters.donorEmail?.toLowerCase());
      }
      if (filters?.status) {
        list = list.filter((d) => d.status === filters.status);
      }
      return list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    },

    findById(id: string): DBDonation | undefined {
      const dbData = ensureDbFile();
      return (dbData.donations || []).find((d) => d.id === id);
    },

    create(donation: Omit<DBDonation, "id" | "createdAt" | "updatedAt">): DBDonation {
      const dbData = ensureDbFile();
      if (!dbData.donations) dbData.donations = [];
      const now = new Date().toISOString();
      const newDonation: DBDonation = {
        ...donation,
        id: `don_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        status: donation.status || "AVAILABLE",
        createdAt: now,
        updatedAt: now,
      };
      dbData.donations.unshift(newDonation);
      saveDb(dbData);
      return newDonation;
    },

    updateStatus(id: string, status: string): DBDonation | undefined {
      const dbData = ensureDbFile();
      if (!dbData.donations) return undefined;
      const target = dbData.donations.find((d) => d.id === id);
      if (target) {
        target.status = status;
        target.updatedAt = new Date().toISOString();
        saveDb(dbData);
        return target;
      }
      return undefined;
    },
  },

  claims: {
    findMany(filters?: { ngoEmail?: string; donationId?: string; status?: string }): DBClaim[] {
      const dbData = ensureDbFile();
      let list = dbData.claims || [];
      if (filters?.ngoEmail) {
        list = list.filter((c) => c.ngoEmail?.toLowerCase() === filters.ngoEmail?.toLowerCase());
      }
      if (filters?.donationId) {
        list = list.filter((c) => c.donationId === filters.donationId);
      }
      if (filters?.status) {
        list = list.filter((c) => c.status === filters.status);
      }
      return list.sort((a, b) => Date.parse(b.updatedAt || b.claimedAt) - Date.parse(a.updatedAt || a.claimedAt));
    },

    findById(id: string): DBClaim | undefined {
      const dbData = ensureDbFile();
      return (dbData.claims || []).find((c) => c.id === id);
    },

    create(claim: Omit<DBClaim, "id" | "claimedAt" | "updatedAt">): DBClaim {
      const dbData = ensureDbFile();
      if (!dbData.claims) dbData.claims = [];
      const now = new Date().toISOString();
      const newClaim: DBClaim = {
        ...claim,
        id: `clm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        status: claim.status || "RESERVED",
        pickupOtp: claim.pickupOtp || "7429",
        dropoffOtp: claim.dropoffOtp || "9814",
        claimedAt: now,
        updatedAt: now,
      };
      dbData.claims.unshift(newClaim);

      if (dbData.donations) {
        const targetDonation = dbData.donations.find((d) => d.id === claim.donationId);
        if (targetDonation) {
          targetDonation.status = "RESERVED";
          targetDonation.updatedAt = now;
        }
      }

      saveDb(dbData);
      return newClaim;
    },

    updateStatus(id: string, status: string, extra?: Partial<DBClaim>): DBClaim | undefined {
      const dbData = ensureDbFile();
      if (!dbData.claims) return undefined;
      const target = dbData.claims.find((c) => c.id === id);
      if (target) {
        target.status = status;
        target.updatedAt = new Date().toISOString();
        if (extra) Object.assign(target, extra);

        if (dbData.donations) {
          const targetDonation = dbData.donations.find((d) => d.id === target.donationId);
          if (targetDonation) {
            targetDonation.status = status;
            targetDonation.updatedAt = new Date().toISOString();
          }
        }

        saveDb(dbData);
        return target;
      }
      return undefined;
    },
  },

  notifications: {
    findMany(filters?: { userId?: string; role?: string }): DBNotification[] {
      const dbData = ensureDbFile();
      let list = dbData.notifications || [];
      if (filters?.userId || filters?.role) {
        list = list.filter((n) => {
          if (n.userId) {
            return filters.userId ? n.userId.toLowerCase() === filters.userId.toLowerCase() : false;
          }
          if (filters.role) {
            return !n.role || n.role === filters.role || n.role === "ALL";
          }
          return true;
        });
      }
      return list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    },

    create(notification: Omit<DBNotification, "id" | "createdAt" | "read">): DBNotification {
      const dbData = ensureDbFile();
      if (!dbData.notifications) dbData.notifications = [];
      const newNotif: DBNotification = {
        ...notification,
        id: `notif_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        read: false,
        createdAt: new Date().toISOString(),
      };
      dbData.notifications.unshift(newNotif);
      saveDb(dbData);
      return newNotif;
    },

    markRead(id: string) {
      const dbData = ensureDbFile();
      if (!dbData.notifications) return;
      const target = dbData.notifications.find((n) => n.id === id);
      if (target) {
        target.read = true;
        saveDb(dbData);
      }
    },

    markAllRead(filters?: { userId?: string; role?: string }) {
      const dbData = ensureDbFile();
      if (!dbData.notifications) return;
      for (const notif of dbData.notifications) {
        if (!filters) {
          notif.read = true;
        } else if (notif.userId && filters.userId) {
          if (notif.userId.toLowerCase() === filters.userId.toLowerCase()) {
            notif.read = true;
          }
        } else if (!notif.userId && filters.role) {
          if (notif.role === filters.role || notif.role === "ALL") {
            notif.read = true;
          }
        }
      }
      saveDb(dbData);
    },
  },
};
