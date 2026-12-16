"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useDashboard } from "../../../components/layout/useDashboard";
export default function DashboardEntry() {
  const dashboard = useDashboard();
  const path = usePathname();
  return (
    <main className="wrap info">
      <p className="eyebrow">ArtHub</p>
      {dashboard === undefined ? (
        <p role="status">Checking your session…</p>
      ) : dashboard?.href === path ? (
        <>
          <h1>{dashboard.label}</h1>
          <p>Dashboard tools are coming soon.</p>
        </>
      ) : (
        <h1>Dashboard unavailable</h1>
      )}
      <Link className="ah-button" href="/">
        Return home
      </Link>
    </main>
  );
}
