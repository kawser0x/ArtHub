"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

// Show delayed feedback without streaming a 200 before a detail page can return 404.
export default function NavigationProgress() {
  const path = usePathname();
  const search = useSearchParams().toString();
  const [pending, setPending] = useState("");
  const current = path + "?" + search;
  useEffect(() => {
    let start: ReturnType<typeof setTimeout>,
      stop: ReturnType<typeof setTimeout>;
    function navigate(event: MouseEvent) {
      if (
        event.button ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link =
        event.target instanceof Element ? event.target.closest("a") : null;
      if (
        !link ||
        link.target ||
        link.download ||
        link.origin !== location.origin ||
        link.pathname + link.search === location.pathname + location.search
      )
        return;
      clearTimeout(start);
      clearTimeout(stop);
      start = setTimeout(() => setPending(current), 180);
      stop = setTimeout(() => setPending(""), 12000);
    }
    document.addEventListener("click", navigate, true);
    return () => {
      clearTimeout(start);
      clearTimeout(stop);
      setPending("");
      document.removeEventListener("click", navigate, true);
    };
  }, [current]);
  return pending === current ? (
    <div className="navigation-progress" role="status">
      Loading…
    </div>
  ) : null;
}
