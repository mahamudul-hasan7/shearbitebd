// A public deployment must use a separate database. Local demos opt in.
export function isDemoMode(env = process.env) {
  if (env.SHAREBITE_DEMO_MODE !== "true") return false;
  try {
    const url = new URL(env.DATABASE_URL);
    return (
      ["postgres:", "postgresql:"].includes(url.protocol) &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) &&
      url.pathname === "/sharebite_bd"
    );
  } catch {
    return false;
  }
}
