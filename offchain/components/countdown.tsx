"use client";

import { useEffect, useState } from "react";

/** Live countdown to a POSIX-ms deadline. Hydration-safe: renders a stable
 *  placeholder on the server/first paint, then ticks once mounted. */
export function Countdown({ deadlineMs }: { deadlineMs: number }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (now === null) {
    return (
      <span style={{ fontVariantNumeric: "tabular-nums", fontFamily: "var(--lx-font-mono)" }}>
        --:--
      </span>
    );
  }

  const remaining = deadlineMs - now;
  if (remaining <= 0) {
    return <span style={{ color: "var(--lx-danger)", fontWeight: 600 }}>Due now</span>;
  }
  const s = Math.floor(remaining / 1000);
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return (
    <span style={{ fontVariantNumeric: "tabular-nums", fontFamily: "var(--lx-font-mono)" }}>
      {mm}:{ss}
    </span>
  );
}
