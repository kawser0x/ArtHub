"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function SessionRefresh() {
  const router = useRouter();
  useEffect(() => {
    const channel =
      "BroadcastChannel" in window
        ? new BroadcastChannel("arthub.session")
        : null;
    if (channel) channel.onmessage = () => window.location.replace("/login");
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
      channel?.close();
    };
  }, [router]);
  return null;
}
