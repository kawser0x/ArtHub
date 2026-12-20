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
  function closeMenu() {
    drawer.current?.close();
  }
  useEffect(() => {
    const desktop = matchMedia("(min-width: 900px)");
    desktop.addEventListener("change", closeMenu);
    window.addEventListener("popstate", closeMenu);
    return () => {
      desktop.removeEventListener("change", closeMenu);
      window.removeEventListener("popstate", closeMenu);
    };
  }, []);
  const navigation = (
    <nav aria-label="Main">
      <div className="nav-pages">
        {links.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={path === href ? "page" : undefined}
            onClick={closeMenu}
          >
            {label}
          </Link>
        ))}
      </div>
      <div className="nav-account">
        {dashboard ? (
          <>
            <Link
              href={dashboard.href}
              className="nav-dashboard"
              onClick={closeMenu}
            >
              <svg
                aria-hidden
                width="18"
                height="18"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
              >
                <path d="M2 2h6v6H2zM12 2h6v6h-6zM2 12h6v6H2zM12 12h6v6h-6z" />
              </svg>
              {dashboard.label}
            </Link>
            <SignOutButton />
          </>
        ) : (
          <>
            <Link href="/login" onClick={closeMenu}>
              Sign in
            </Link>
            <Link href="/register" onClick={closeMenu} className="ah-button">
              Create account <span aria-hidden>→</span>
            </Link>
          </>
        )}
      </div>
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
              aria-controls="site-menu"
              onPress={() => drawer.current?.showModal()}
            >
              <svg
                aria-hidden
                width="19"
                height="18"
                viewBox="0 0 20 18"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="1.8"
              >
                <path d="M2 3h16M2 9h16M2 15h10" />
              </svg>
              Menu
            </AppButton>
          </div>
        </div>
        <dialog
          id="site-menu"
          ref={drawer}
          className="drawer"
          aria-label="Site navigation"
          onClick={(event) => {
            if (
              event.target === event.currentTarget &&
              event.clientX < event.currentTarget.getBoundingClientRect().left
            )
              closeMenu();
          }}
        >
          <div className="drawer-title">
            <strong className="brand">ArtHub</strong>
            <AppButton variant="quiet" onPress={closeMenu}>
              Close <span aria-hidden>×</span>
            </AppButton>
          </div>
          {navigation}
          <Link className="drawer-privacy" href="/privacy" onClick={closeMenu}>
            Privacy policy
          </Link>
        </dialog>
      </header>
    </>
  );
}
