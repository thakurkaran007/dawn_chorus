"use client";

import { useEffect, useState } from "react";
import { StatusPulse } from "./status-pulse";
import { cn } from "@/lib/utils";

interface SiteHeaderProps {
  reachable: boolean;
  /** null while we don't have a device reading yet (first load) */
  deviceOnline: boolean | null;
}

export function SiteHeader({ reachable, deviceOnline }: SiteHeaderProps) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <header className="border-b border-moss-line">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div className="flex items-baseline gap-2.5">
          <span className="font-display text-2xl italic text-ink">Dawn Chorus</span>
          <span className="hidden font-mono text-xs uppercase tracking-widest text-ink-muted sm:inline">
            bioacoustic monitor
          </span>
        </div>

        <div className="flex items-center gap-3">
          {/* Prominent device status — this is the "is the box in the field alive" signal */}
          <span
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-mono text-[11px] font-medium uppercase tracking-widest shadow-sm",
              deviceOnline === null
                ? "bg-moss-line/60 text-ink-muted"
                : deviceOnline
                ? "bg-moss text-paper"
                : "bg-brick text-paper"
            )}
            role="status"
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                deviceOnline === null
                  ? "bg-ink-muted"
                  : "animate-pulse-ring bg-paper"
              )}
            />
            {deviceOnline === null ? "checking device" : deviceOnline ? "device online" : "device offline"}
          </span>

          <div className="flex items-center gap-2 font-mono text-xs text-ink-muted">
            <span className="hidden items-center gap-2 sm:flex">
              <StatusPulse online={reachable} />
              {reachable ? "collector online" : "collector unreachable"}
            </span>
            <time className="tabular-nums">
              {now ? now.toLocaleTimeString(undefined, { hour12: false }) : "--:--:--"}
            </time>
          </div>
        </div>
      </div>
    </header>
  );
}
