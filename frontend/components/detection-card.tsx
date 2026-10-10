"use client";

import { useEffect, useRef, useState } from "react";
import { Play, Pause, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn, relativeTime } from "@/lib/utils";
import { api, type RecentEvent } from "@/lib/api";

const FRESH_WINDOW_MS = 2 * 60 * 1000;

function confidenceTone(pct: number) {
  if (pct >= 80) {
    return {
      rail: "bg-moss",
      badge: "bg-moss/15 text-moss",
    };
  }
  if (pct >= 50) {
    return {
      rail: "bg-signal",
      badge: "bg-signal/15 text-signal",
    };
  }
  return {
    rail: "bg-ink-muted/40",
    badge: "bg-ink-muted/10 text-ink-muted",
  };
}

export function DetectionCard({ event }: { event: RecentEvent }) {
  const [playing, setPlaying] = useState(false);
  const [fresh, setFresh] = useState(
    Date.now() - new Date(event.timestamp_utc).getTime() < FRESH_WINDOW_MS
  );
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const top = event.detections[0];
  const confidencePct = Math.round((top?.confidence ?? 0) * 100);
  const tone = confidenceTone(confidencePct);

  // The "NEW" badge should fade on its own once the detection ages past
  // the fresh window, not just at first render.
  useEffect(() => {
    if (!fresh) return;
    const msLeft = FRESH_WINDOW_MS - (Date.now() - new Date(event.timestamp_utc).getTime());
    const id = setTimeout(() => setFresh(false), Math.max(msLeft, 0));
    return () => clearTimeout(id);
  }, [fresh, event.timestamp_utc]);

  function toggle() {
    if (!audioRef.current) return;
    if (playing) {
      audioRef.current.pause();
    } else {
      audioRef.current.play();
    }
  }

  return (
    <li
      className={cn(
        "animate-rise group relative flex gap-4 overflow-hidden rounded-lg border bg-paper-2 p-4 pl-5 transition-all",
        fresh ? "border-moss/60 shadow-sm" : "border-moss-line hover:border-moss-line hover:shadow-sm"
      )}
    >
      {/* Confidence rail — one clean accent instead of a texture behind the text */}
      <span className={cn("absolute inset-y-3 left-0 w-[3px] rounded-full", tone.rail)} />

      {event.audio_url ? (
        <>
          <Button
            variant="outline"
            size="icon"
            onClick={toggle}
            aria-label={playing ? "Pause clip" : "Play clip"}
            className="h-10 w-10 shrink-0 self-center rounded-full"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </Button>
          <audio
            ref={audioRef}
            src={api.clipUrl(event.audio_url)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            preload="none"
          />
        </>
      ) : (
        <span className="flex h-10 w-10 shrink-0 items-center justify-center self-center rounded-full border border-moss-line text-ink-muted">
          <Volume2 className="h-4 w-4 opacity-40" />
        </span>
      )}

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="truncate font-medium text-ink">
            {top?.common_name ?? "Unidentified"}
          </span>
          <span className="truncate font-display text-sm italic text-ink-muted">
            {top?.scientific_name}
          </span>
          {fresh && (
            <span className="flex items-center gap-1 rounded-full bg-moss px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-widest text-paper">
              <span className="h-1 w-1 rounded-full bg-paper" />
              new
            </span>
          )}
        </div>
        <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
          {relativeTime(event.timestamp_utc)}
        </p>

        {event.detections.length > 1 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {event.detections.slice(1, 5).map((d, i) => (
              <span
                key={i}
                className="rounded-full border border-moss-line px-2 py-0.5 font-mono text-[10px] text-ink-muted"
              >
                {d.common_name} · {Math.round(d.confidence * 100)}%
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="hidden shrink-0 flex-col items-end justify-center gap-0.5 sm:flex">
        <span className={cn("rounded-full px-2.5 py-1 font-mono text-xs font-semibold tabular-nums", tone.badge)}>
          {top ? `${confidencePct}%` : "—"}
        </span>
        <span className="font-mono text-[9px] uppercase tracking-widest text-ink-muted">
          confidence
        </span>
      </div>
    </li>
  );
}
