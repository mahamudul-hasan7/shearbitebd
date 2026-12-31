import { ClaimStatus } from "@/lib/constants/statuses";

export type ClaimFilter = "RECEIPT" | "DISTRIBUTION" | "ALL" | ClaimStatus.RESERVED | ClaimStatus.ASSIGNED | ClaimStatus.PICKED_UP | ClaimStatus.DELIVERED | ClaimStatus.DISTRIBUTED | ClaimStatus.EXPIRED | ClaimStatus.DISPUTED | ClaimStatus.CANCELLED;

export const CLAIM_FILTERS: ReadonlyArray<{ value: ClaimFilter; label: string; labelBn: string }> = [
  { value: "ALL", label: "All", labelBn: "সব ক্লেইম" },
  { value: "RECEIPT", label: "Receipt pending", labelBn: "রসিদ বাকি" },
  { value: "DISTRIBUTION", label: "Distribution pending", labelBn: "বিতরণ বাকি" },
  { value: ClaimStatus.RESERVED, label: "Reserved", labelBn: "সংরক্ষিত" },
  { value: ClaimStatus.ASSIGNED, label: "Assigned", labelBn: "ভলান্টিয়ার নির্ধারিত" },
  { value: ClaimStatus.PICKED_UP, label: "Picked up", labelBn: "পথে" },
  { value: ClaimStatus.DELIVERED, label: "Delivered", labelBn: "পৌঁছেছে" },
  { value: ClaimStatus.DISPUTED, label: "Under review", labelBn: "পর্যালোচনাধীন" },
  { value: ClaimStatus.DISTRIBUTED, label: "Distributed", labelBn: "বিতরণ সম্পন্ন" },
  { value: ClaimStatus.CANCELLED, label: "Cancelled", labelBn: "বাতিল" },
  { value: ClaimStatus.EXPIRED, label: "Expired", labelBn: "মেয়াদোত্তীর্ণ" },
];

export const ACTIVE_CLAIM_STATUSES = new Set<ClaimStatus>([
  ClaimStatus.RESERVED,
  ClaimStatus.ASSIGNED,
  ClaimStatus.PICKED_UP,
  ClaimStatus.DELIVERED,
]);

export const COMPLETED_CLAIM_STATUSES = new Set<ClaimStatus>([
  ClaimStatus.DISTRIBUTED,
]);

type ReceiptState = { receiptRecorded?: boolean; distributionBlocked?: boolean; distributionRecorded?: boolean };

export function deliveryTask(status: string, info: ReceiptState) {
  if (status !== ClaimStatus.DELIVERED || info.distributionBlocked || info.distributionRecorded) return;
  if (info.receiptRecorded === false) return "RECEIPT";
  if (info.receiptRecorded) return "DISTRIBUTION";
}

export function matchesClaimFilter(filter: ClaimFilter, item: import("@/services").ClaimCoordinationDetails) {
  return filter === "ALL" || item.claim.status === filter || deliveryTask(item.claim.status, item) === filter;
}
