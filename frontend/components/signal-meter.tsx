import { cn } from "@/lib/utils";

interface SignalMeterProps {
  /** 0-100 */
  value: number;
  segments?: number;
  orientation?: "horizontal" | "vertical";
  className?: string;
  tone?: "signal" | "sky";
}

/**
 * A segmented bar-array meter, styled after a recording level (VU) meter.
 * Used anywhere we'd otherwise reach for a generic progress bar: detection
 * confidence, relative species activity, battery level.
 */
export function SignalMeter({
  value,
  segments = 10,
  orientation = "horizontal",
  className,
  tone = "signal",
}: SignalMeterProps) {
  const lit = Math.round((Math.min(100, Math.max(0, value)) / 100) * segments);
  const litColor = tone === "signal" ? "bg-signal" : "bg-sky";

  return (
    <div
      className={cn(
        "flex gap-[3px]",
        orientation === "vertical" ? "flex-col-reverse" : "flex-row",
        className
      )}
      role="img"
      aria-label={`${Math.round(value)} percent`}
    >
      {Array.from({ length: segments }).map((_, i) => (
        <span
          key={i}
          className={cn(
            "rounded-[1px]",
            orientation === "vertical" ? "h-[3px] w-full" : "h-3.5 w-[3px]",
            i < lit ? litColor : "bg-moss-line"
          )}
        />
      ))}
    </div>
  );
}
