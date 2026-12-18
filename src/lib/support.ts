import { ROUTES } from "@/lib/routes";

export type SupportTicketRow = {
  id: string;
  subject: string;
  message: string;
  category: string;
  referenceId: string | null;
  createdAt: string;
  resolvedAt: string | null;
  reply: string | null;
};

export const supportInbox = ROUTES.admin.reports + "?tab=support";

export function supportHref(role: string) {
  if (role === "VOLUNTEER") return ROUTES.volunteer.support;
  if (role === "NGO") return ROUTES.ngo.support;
  return ROUTES.donor.support;
}
