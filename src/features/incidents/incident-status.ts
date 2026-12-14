import type { IncidentStatus } from "../../lib/constants/domain";

const reportLabels: Record<IncidentStatus, string> = {
  SUBMITTED: "Submitted — awaiting review",
  UNDER_REVIEW: "Under review",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

export function incidentStatusLabel(status: IncidentStatus) {
  return reportLabels[status] ?? "Incident report";
}

export function isOpenReport(status: IncidentStatus) {
  return status === "SUBMITTED" || status === "UNDER_REVIEW";
}
