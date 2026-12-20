export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startExpiryScheduler } = await import("@/lib/realtime/expiry-scheduler");
    startExpiryScheduler();
  }
}
