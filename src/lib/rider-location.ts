export function isLiveRiderFix(sharing: boolean | undefined, recordedAt: string | undefined, now: number | null) {
  if (!sharing || !recordedAt || now === null) return false;
  return Date.parse(recordedAt) > now - 60_000;
}
