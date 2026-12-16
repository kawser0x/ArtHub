const key = "arthub.pendingVerification";
export type Pending = { email: string; retryAt: number };
export function rememberVerification(email: string, delay = 60) {
  const value = { email, retryAt: Date.now() + delay * 1000 };
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Allow manual entry when storage is unavailable. */
  }
  return value;
}
export function readVerification(clear = false): Pending | null {
  try {
    if (!clear) {
      const value = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if (
        typeof value?.email === "string" &&
        value.email.includes("@") &&
        Number.isFinite(value.retryAt) &&
        value.retryAt > Date.now() - 900000
      )
        return value;
    }
    sessionStorage.removeItem(key);
  } catch {
    /* Storage may be blocked. */
  }
  return null;
}
export function secondsLeft(retryAt: number, now: number) {
  return Math.max(0, Math.ceil((retryAt - now) / 1000));
}
