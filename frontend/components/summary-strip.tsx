"use client";

import { Select } from "@/components/ui/select";

interface SummaryStripProps {
  totalDetections: number | null;
  window: string;
  onWindowChange: (w: string) => void;
}

export function SummaryStrip({ totalDetections, window, onWindowChange }: SummaryStripProps) {
  return (
    <section className="border-b border-moss-line bg-paper-2/50">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-moss">
            live field feed
          </p>
          <h1 className="mt-1 font-display text-4xl italic leading-tight text-ink sm:text-5xl">
            Who&rsquo;s singing right now
          </h1>
          <p className="mt-2 max-w-md text-sm text-ink-muted">
            The edge device listens continuously and reports species detections
            straight from the field, no cloud round-trip required.
          </p>
        </div>

        <div className="flex flex-col items-start gap-3 sm:items-end">
          <div className="text-right">
            <div className="font-mono text-4xl tabular-nums text-ink">
              {totalDetections === null ? "—" : totalDetections.toLocaleString()}
            </div>
            <div className="font-mono text-xs uppercase tracking-widest text-ink-muted">
              detections in window
            </div>
          </div>
          <Select value={window} onChange={(e) => onWindowChange(e.target.value)}>
            <option value="24h">Last 24h</option>
            <option value="7d">Last 7d</option>
            <option value="30d">Last 30d</option>
          </Select>
        </div>
      </div>
    </section>
  );
}
