"use client";
import SignOutButton from "../../features/auth/SignOutButton";
import Brand from "./Brand";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import AppButton from "../ui/AppButton";
import { links } from "./navigation";
import { useDashboard } from "./useDashboard";

export default function SiteHeader() {
  const path = usePathname();
  const dashboard = useDashboard();
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const desktop = matchMedia("(min-width: 900px)");
    function close() {
      drawer.current?.close();
    }
    desktop.addEventListener("change", close);
    window.addEventListener("popstate", close);
    return () => {
      desktop.removeEventListener("change", close);
      window.removeEventListener("popstate", close);
    };
  }, []);
  const items = [
    ...links,
    ...(dashboard
      ? [dashboard]
      : [
          { href: "/login", label: "Sign in" },
          { href: "/register", label: "Create account" },
        ]),
  ];
  const navigation = (
    <nav aria-label="Main">
      {items.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={path === href ? "page" : undefined}
          onClick={() => drawer.current?.close()}
        >
          {label}
        </Link>
      ))}
      {dashboard && <SignOutButton />}
    </nav>
  );
  return (
    <>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header id="top" className="site-header" tabIndex={-1}>
        <div className="wrap flex items-center justify-between">
          <Brand />
          <div className="desktop-nav">{navigation}</div>
          <div className="mobile-nav">
            <AppButton
              variant="secondary"
              aria-haspopup="dialog"
              onPress={() => drawer.current?.showModal()}
            >
              <svg
                aria-hidden="true"
                width="18"
                height="16"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M0 2h18M0 8h18M0 14h18" />
              </svg>
              Menu
            </AppButton>
          </div>
        </div>
        <dialog ref={drawer} className="drawer" aria-label="Site navigation">
          <div className="flex items-center justify-between mb-6">
            <strong>ArtHub</strong>
            <AppButton variant="quiet" onPress={() => drawer.current?.close()}>
              Close <span aria-hidden>×</span>
            </AppButton>
          </div>
          {navigation}
        </dialog>
      </header>
    </>
  );
}
