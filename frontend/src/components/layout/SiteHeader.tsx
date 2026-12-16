"use client";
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
    const desktop = matchMedia("(min-width: 800px)");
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
  const items = dashboard ? [...links, dashboard] : links;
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
    </nav>
  );
  return (
    <>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header id="top" className="site-header" tabIndex={-1}>
        <div className="wrap flex items-center justify-between">
          <Link className="brand" href="/">
            <svg width="34" height="38" viewBox="0 0 34 38" aria-hidden="true">
              <path fill="currentColor" d="M1 36V17a16 16 0 0132 0v19z" />
              <circle cx="18" cy="13" r="5" fill="var(--ah-on-primary)" />
              <path
                d="M1 21q16 0 24 15M10 36q7-14 23-16"
                fill="none"
                stroke="var(--ah-on-primary)"
                strokeWidth="2"
              />
            </svg>
            ArtHub
          </Link>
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
