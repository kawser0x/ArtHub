"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { sessionEvents } from "../../lib/auth/client";

export default function SessionRefresh() {
  const router = useRouter();
  useEffect(() => {
    function logout(event: MessageEvent) {
      if (event.data === "logout") window.location.replace("/login");
    }
    sessionEvents?.addEventListener("message", logout);
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    function refresh() {
      router.refresh();
    }
    window.addEventListener("pageshow", restore);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("focus", refresh);
      sessionEvents?.removeEventListener("message", logout);
    };
  }, [router]);
  return null;
}
