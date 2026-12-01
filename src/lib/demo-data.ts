// Exact synthetic identities only. A sample image or a name containing "demo"
// does not make a real person's record demonstration data.
export const DEMO_EMAILS = ["donor@sharebite.demo", "ngo@sharebite.demo", "volunteer@sharebite.demo"] as const;
export function isDemoAccount(email?: string | null) {
  return DEMO_EMAILS.some(value => value === email?.trim().toLowerCase());
}
export const SHOWCASE_DONATION_IDS = ["don_showcase_dist_1", "don_showcase_dist_2", "don_showcase_dist_3", "don_showcase_dist_4", "don_showcase_avail_1", "don_showcase_active_1", "don_showcase_dispatch_1"] as const;
export const SHOWCASE_REQUEST_IDS = ["req_showcase_badda", "req_showcase_dhanmondi", "req_showcase_mirpur"] as const;
