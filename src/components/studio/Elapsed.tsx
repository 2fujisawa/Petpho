"use client";

import { useEffect, useState } from "react";

// Seconds since a job started. Mounted only while that job runs.
export function Elapsed({ since }: { since: number }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const tick = () => setSeconds(Math.max(0, Math.floor((Date.now() - since) / 1000)));
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [since]);
  // Hidden from screen readers, which would otherwise read out every second.
  return <span aria-hidden className="tabular-nums">{seconds}s</span>;
}
