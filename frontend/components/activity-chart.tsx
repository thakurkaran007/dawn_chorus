"use client";

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { HourlyBucket } from "@/lib/api";

function formatHour(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: "numeric",
    hour12: true,
  });
}

export function ActivityChart({
  data,
  loading,
}: {
  data: HourlyBucket[] | null;
  loading: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Acoustic activity</CardTitle>
        <CardDescription>Detections per hour across the window.</CardDescription>
      </CardHeader>
      <div className="h-[220px] px-3 pb-4">
        {loading && !data ? (
          <Skeleton className="h-full" />
        ) : data && data.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-ink-muted">
            No activity recorded in this window yet.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data ?? []} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="activityFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#D98E2B" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#D98E2B" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#C9CBB8" strokeDasharray="2 4" />
              <XAxis
                dataKey="hour"
                tickFormatter={formatHour}
                tick={{ fontSize: 11, fill: "#5B685F", fontFamily: "var(--font-mono)" }}
                axisLine={{ stroke: "#C9CBB8" }}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "#5B685F", fontFamily: "var(--font-mono)" }}
                axisLine={false}
                tickLine={false}
                width={28}
              />
              <Tooltip
                labelFormatter={(v) => formatHour(String(v))}
                contentStyle={{
                  background: "#F5F3EA",
                  border: "1px solid #C9CBB8",
                  borderRadius: 6,
                  fontSize: 12,
                  fontFamily: "var(--font-sans)",
                }}
              />
              <Area
                type="monotone"
                dataKey="count"
                stroke="#D98E2B"
                strokeWidth={2}
                fill="url(#activityFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </Card>
  );
}
