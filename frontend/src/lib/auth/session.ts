import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { dashboardFor } from "../../components/layout/navigation";

// Only forward Better Auth's signed session to the configured private API.
async function sessionDashboard() {
  const jar = await cookies();
  const token =
    jar.get("__Secure-better-auth.session_token") ??
    jar.get("better-auth.session_token");
  if (!token) return null;
  try {
    const endpoint = new URL(
      "/api/me",
      process.env.API_ORIGIN || "http://127.0.0.1:4000",
    );
    const response = await fetch(endpoint, {
      cache: "no-store",
      redirect: "error",
      headers: { cookie: token.name + "=" + encodeURIComponent(token.value) },
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 401 || response.status === 403) return null;
    if (!response.ok) return "unavailable";
    return dashboardFor((await response.json()).role);
  } catch {
    return "unavailable";
  }
}

export async function redirectSignedIn() {
  const dashboard = await sessionDashboard();
  if (dashboard && dashboard !== "unavailable") redirect(dashboard.href);
}

export async function requireDashboard(path?: string) {
  const dashboard = await sessionDashboard();
  if (!dashboard) redirect("/login");
  if (dashboard === "unavailable") return null;
  if (path !== dashboard.href) redirect(dashboard.href);
  return dashboard;
}
