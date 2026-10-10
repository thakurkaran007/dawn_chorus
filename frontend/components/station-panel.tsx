import type { ReactNode } from "react";
import { Battery, BatteryLow, Gauge, Radio, Clock } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPulse } from "@/components/status-pulse";
import { UptimeRing } from "@/components/uptime-ring";
import { Sparkline } from "@/components/sparkline";
import { relativeTime } from "@/lib/utils";
import type { DeviceStatus } from "@/lib/api";

function StatBlock({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-moss-line text-ink-muted">
        {icon}
      </span>
      <div className="min-w-0">
        <div className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">{label}</div>
        <div className="truncate font-mono text-sm text-ink">{value}</div>
      </div>
    </div>
  );
}

export function StationPanel({
  device,
  loading,
}: {
  device: DeviceStatus | null;
  loading: boolean;
}) {
  if (loading && !device) {
    return (
      <section className="mx-auto max-w-6xl px-6 py-8">
        <h2 className="font-mono text-xs uppercase tracking-widest text-ink-muted">Station</h2>
        <Skeleton className="mt-3 h-[280px] w-full" />
      </section>
    );
  }

  if (!device) {
    return (
      <section className="mx-auto max-w-6xl px-6 py-8">
        <h2 className="font-mono text-xs uppercase tracking-widest text-ink-muted">Station</h2>
        <Card className="mt-3 p-8 text-center">
          <p className="font-display text-xl italic text-ink">No station registered yet</p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-ink-muted">
            Once the field device pushes its first event, it will appear here
            with live health metrics — uptime, battery, and inference latency.
          </p>
        </Card>
      </section>
    );
  }

  const battery = device.battery_pct;
  const BatteryIcon = battery !== null && battery < 20 ? BatteryLow : Battery;
  const batterySeries = device.history.map((h) => ({ t: h.t, value: h.battery_pct }));
  const latencySeries = device.history.map((h) => ({ t: h.t, value: h.latency_ms }));

  return (
    <section className="mx-auto max-w-6xl px-6 py-8">
      <h2 className="font-mono text-xs uppercase tracking-widest text-ink-muted">Station</h2>

      {!device.online && (
        <div className="mt-3 rounded-md border border-brick-muted bg-brick-muted/40 px-4 py-2.5 font-mono text-xs text-brick">
          This station hasn&rsquo;t reported in — showing the last known reading from{" "}
          {relativeTime(device.last_seen)}.
        </div>
      )}

      <Card className="mt-3 overflow-hidden">
        <div className="grid grid-cols-1 gap-6 p-6 md:grid-cols-[auto_1fr] md:items-center md:gap-10">
          {/* Identity + uptime */}
          <div className="flex items-center gap-5">
            <UptimeRing value={device.uptime_pct_24h} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-2xl italic text-ink">{device.name}</span>
                <StatusPulse online={device.online} />
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                {device.online ? "reporting now" : `last seen ${relativeTime(device.last_seen)}`}
                {" · "}
                {device.power_source ? device.power_source : "wired"}
              </p>
            </div>
          </div>

          {/* Stat strip */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
            <StatBlock
              icon={<Gauge className="h-4 w-4" />}
              label="inference"
              value={device.avg_latency_ms !== null ? `${device.avg_latency_ms} ms` : "—"}
            />
            <StatBlock
              icon={<BatteryIcon className="h-4 w-4" />}
              label="battery"
              value={battery !== null ? `${Math.round(battery)}%` : "wired"}
            />
            <StatBlock
              icon={<Radio className="h-4 w-4" />}
              label="segments / 24h"
              value={device.total_events_24h.toLocaleString()}
            />
            <StatBlock
              icon={<Clock className="h-4 w-4" />}
              label="last seen"
              value={relativeTime(device.last_seen)}
            />
          </div>
        </div>

        {/* History sparklines, driven by the same window the backend keeps for the panel */}
        <div className="grid grid-cols-1 gap-px border-t border-moss-line bg-moss-line sm:grid-cols-2">
          <div className="bg-paper-2 px-5 py-4">
            <span className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
              battery, recent pushes
            </span>
            <div className="mt-2 text-moss">
              <Sparkline data={batterySeries} />
            </div>
          </div>
          <div className="bg-paper-2 px-5 py-4">
            <span className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
              inference latency, recent pushes
            </span>
            <div className="mt-2 text-signal">
              <Sparkline data={latencySeries} />
            </div>
          </div>
        </div>
      </Card>
    </section>
  );
}
