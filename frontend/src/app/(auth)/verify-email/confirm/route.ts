import { NextResponse, type NextRequest } from "next/server";

// Exchange the single-use token once. Reloads see a short-lived receipt only.
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");
  const headers = {
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
  };
  function redirect(result: string) {
    return new NextResponse(null, {
      status: 303,
      headers: { ...headers, Location: "/verify-email?result=" + result },
    });
  }
  if (request.method !== "GET" || !token) return redirect("expired");
  const api = new URL(
    "/api/auth/verify-email",
    process.env.API_ORIGIN || "http://127.0.0.1:4000",
  );
  api.searchParams.set("token", token);
  try {
    const response = await fetch(api, {
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 400 || response.status === 401)
      return redirect("expired");
    if (!response.ok || (await response.json()).status !== true)
      return redirect("unavailable");
    const receipt = crypto.randomUUID();
    const next = redirect(receipt);
    next.cookies.set("arthub-verification", receipt, {
      path: "/verify-email",
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      maxAge: 900,
    });
    return next;
  } catch {
    return redirect("unavailable");
  }
}
