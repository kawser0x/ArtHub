import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { dashboardFor } from "../../components/layout/navigation";
import type { Profile } from "../../features/profile/api";

// Only forward Better Auth's signed session to the configured private API.
export async function sessionProfile() {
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
    const profile: Profile = await response.json();
    const dashboard = dashboardFor(profile.role);
    return dashboard ? { dashboard, profile } : null;
  } catch {
    return "unavailable";
  }
}

export async function redirectSignedIn() {
  const session = await sessionProfile();
  if (session && session !== "unavailable") redirect(session.dashboard.href);
}

export async function requireProfile() {
  const session = await sessionProfile();
  if (!session) redirect("/login");
  return session === "unavailable" ? null : session;
}

export async function requireDashboard(path?: string) {
  const session = await requireProfile();
  if (!session) return null;
  const { dashboard } = session;
  if (path !== dashboard.href) redirect(dashboard.href);
  return dashboard;
}
