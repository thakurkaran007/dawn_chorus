import { cn } from "@/lib/utils";

/**
 * Radial gauge for uptime_pct_24h. Reuses the same tone thresholds as
 * DeviceCard's battery-low check: healthy reads moss, marginal reads
 * signal (amber), degraded reads brick — so a glance at the ring alone
 * tells you which bucket the station is in before you read the number.
 */
export function UptimeRing({
  value,
  size = 76,
  strokeWidth = 6,
}: {
  value: number;
  size?: number;
  strokeWidth?: number;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, value));
  const offset = circumference * (1 - clamped / 100);

  const tone =
    clamped >= 90 ? "text-moss" : clamped >= 70 ? "text-signal" : "text-brick";

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${Math.round(clamped)} percent uptime, last 24 hours`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
          className="stroke-moss-line"
          fill="none"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          fill="none"
          stroke="currentColor"
          className={cn("transition-[stroke-dashoffset] duration-700 ease-out", tone)}
        />
      </svg>
      <div className="absolute flex flex-col items-center leading-none">
        <span className="font-mono text-sm font-medium tabular-nums text-ink">
          {Math.round(clamped)}%
        </span>
        <span className="mt-0.5 font-mono text-[9px] uppercase tracking-widest text-ink-muted">
          uptime
        </span>
      </div>
    </div>
  );
}
