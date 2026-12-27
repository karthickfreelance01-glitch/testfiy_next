"use client";

import { useEffect, useState } from "react";
import { hms } from "@/lib/format";

/**
 * Ticks down from a server reading of seconds left; each new reading re-anchors
 * it, and `running={false}` freezes it (STOP).
 */
export function useCountdown(seconds: number, running = true) {
  const [anchor, setAnchor] = useState(() => ({ seconds, running, at: Date.now() }));
  const [now, setNow] = useState(anchor.at);
  // A new server reading, or STOP/RESUME, re-anchors the countdown (state adjusted during render).
  if (anchor.seconds !== seconds || anchor.running !== running) {
    const at = Date.now();
    setAnchor({ seconds, running, at });
    setNow(at);
  }
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);
  return running ? Math.max(0, anchor.seconds - Math.floor((now - anchor.at) / 1000)) : seconds;
}

export function Countdown({ seconds, running = true, className = "" }: { seconds: number; running?: boolean; className?: string }) {
  const left = useCountdown(seconds, running);
  return <span className={`tabular-nums ${className}`}>{hms(left)}</span>;
}
