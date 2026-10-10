"use client";

import { useId } from "react";
import { AreaChart, Area, ResponsiveContainer, YAxis } from "recharts";
import { cn } from "@/lib/utils";

interface SparklinePoint {
  t: string;
  value: number | null;
}

/**
 * A quiet, axis-free trend line for a single metric over recent pushes.
 * Color comes from `currentColor` — wrap this in an element with a text-*
 * class (text-moss, text-signal, etc.) to theme it, same convention as
 * SignalMeter's `tone` prop.
 */
export function Sparkline({
  data,
  height = 40,
  className,
}: {
  data: SparklinePoint[];
  height?: number;
  className?: string;
}) {
  const gradientId = useId();
  const clean = data.filter(
    (d): d is { t: string; value: number } => d.value !== null
  );

  if (clean.length < 2) {
    return (
      <div
        className={cn("flex items-center justify-center font-mono text-[10px] text-ink-muted", className)}
        style={{ height }}
      >
        not enough pushes yet
      </div>
    );
  }

  return (
    <div className={className} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={clean} margin={{ top: 2, right: 1, bottom: 0, left: 1 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity={0.35} />
              <stop offset="100%" stopColor="currentColor" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <YAxis hide domain={["dataMin - 2", "dataMax + 2"]} />
          <Area
            type="monotone"
            dataKey="value"
            stroke="currentColor"
            strokeWidth={1.5}
            fill={`url(#${gradientId})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
