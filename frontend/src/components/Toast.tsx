"use client";
import { useEffect, useState } from "react";
export function notify(message: string) {
  window.dispatchEvent(new CustomEvent("arthub-notice", { detail: message }));
}
export default function Toast() {
  const [message, setMessage] = useState("");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function receive(e: Event) {
      clearTimeout(timer);
      setMessage((e as CustomEvent<string>).detail);
      timer = setTimeout(() => setMessage(""), 5000);
    }
    window.addEventListener("arthub-notice", receive);
    return () => {
      window.removeEventListener("arthub-notice", receive);
      clearTimeout(timer);
    };
  }, []);
  return (
    <div role="status" className="toast" aria-atomic="true">
      {message && (
        <>
          ✓ {message}{" "}
          <button
            aria-label="Dismiss notification"
            onClick={() => setMessage("")}
          >
            ×
          </button>
        </>
      )}
    </div>
  );
}
