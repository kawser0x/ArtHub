"use client";
import { useEffect, useState } from "react";
import { dashboardFor } from "./navigation";

export function useDashboard() {
  const [dashboard, setDashboard] = useState<ReturnType<typeof dashboardFor>>();
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const response = await fetch("/api/me", {
          cache: "no-store",
          signal: controller.signal,
        });
        const user = response.ok ? await response.json() : null;
        if (!controller.signal.aborted) setDashboard(dashboardFor(user?.role));
      } catch {
        if (!controller.signal.aborted) setDashboard(null);
      }
    };
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return dashboard;
}
