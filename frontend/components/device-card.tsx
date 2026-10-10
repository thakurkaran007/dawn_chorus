import { Battery, BatteryLow, Gauge } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusPulse } from "@/components/status-pulse";
import { SignalMeter } from "@/components/signal-meter";
import { relativeTime } from "@/lib/utils";
import type { DeviceStatus } from "@/lib/api";

export function DeviceCard({ device }: { device: DeviceStatus }) {
  const battery = device.battery_pct;
  const BatteryIcon = battery !== null && battery < 20 ? BatteryLow : Battery;

  return (
    <Card className="min-w-[220px] shrink-0 p-4">
      <div className="flex items-center justify-between">
        <span className="font-medium text-ink">{device.name}</span>
        <StatusPulse online={device.online} />
      </div>
      <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
        {device.online ? "reporting" : `last seen ${relativeTime(device.last_seen)}`}
      </p>

      <div className="mt-4 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-xs text-ink-muted">
            <Gauge className="h-3.5 w-3.5" /> inference
          </span>
          <span className="font-mono text-xs text-ink">
            {device.avg_latency_ms !== null ? `${device.avg_latency_ms} ms` : "—"}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-xs text-ink-muted">
            <BatteryIcon className="h-3.5 w-3.5" /> battery
          </span>
          {battery !== null ? (
            <SignalMeter
              value={battery}
              segments={8}
              tone={battery < 20 ? "signal" : "sky"}
              className="w-16"
            />
          ) : (
            <span className="font-mono text-xs text-ink-muted">wired</span>
          )}
        </div>
      </div>
    </Card>
  );
}
