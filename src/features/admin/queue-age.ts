export function formatQueueAge(when: string, now: number, locale: "bn" | "en") {
  const timestamp = Date.parse(when);
  if (!now || !Number.isFinite(timestamp)) return "—";
  const minutes = Math.max(0, Math.floor((now - timestamp) / 60_000));
  if (!minutes) return locale === "bn" ? "এইমাত্র" : "Just now";
  if (minutes >= 7 * 1440)
    return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Dhaka",
    }).format(timestamp);
  const relative = new Intl.RelativeTimeFormat(locale, { style: "short" });
  if (minutes >= 1440)
    return relative.format(-Math.floor(minutes / 1440), "day");
  if (minutes >= 60) return relative.format(-Math.floor(minutes / 60), "hour");
  return relative.format(-minutes, "minute");
}
