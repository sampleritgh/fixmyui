"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

/**
 * Free cloud servers "sleep" after 15 minutes without visitors and take ~1 minute to wake up.
 * This banner pings the API when the page opens and tells the visitor what's happening,
 * instead of letting the first audit look broken.
 */
export function ServerStatus() {
  const [state, setState] = useState<"checking" | "waking" | "ready" | "down">("checking");

  useEffect(() => {
    let cancelled = false;
    const slow = setTimeout(() => !cancelled && setState((s) => (s === "checking" ? "waking" : s)), 2500);
    const started = Date.now();

    async function ping() {
      try {
        if (await api.health()) {
          if (!cancelled) setState("ready");
          return;
        }
      } catch {
        /* server still asleep */
      }
      if (cancelled) return;
      if (Date.now() - started > 120_000) setState("down");
      else setTimeout(ping, 4000);
    }
    ping();
    return () => {
      cancelled = true;
      clearTimeout(slow);
    };
  }, []);

  if (state === "waking") {
    return (
      <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        ⏳ Waking up the free server… this takes up to a minute after a quiet period. You can type your URL meanwhile.
      </p>
    );
  }
  if (state === "down") {
    return (
      <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
        The API isn&apos;t responding. Please refresh in a minute.
      </p>
    );
  }
  return null;
}
