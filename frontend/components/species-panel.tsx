import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SignalMeter } from "@/components/signal-meter";

export function SpeciesPanel({
  counts,
  loading,
}: {
  counts: Record<string, number> | null;
  loading: boolean;
}) {
  const entries = counts
    ? Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8)
    : null;
  const max = entries?.length ? entries[0][1] : 1;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Most active species</CardTitle>
        <CardDescription>Ranked by detections in the window.</CardDescription>
      </CardHeader>
      <div className="space-y-3 px-5 pb-5">
        {loading && !entries &&
          Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-5" />)}

        {entries && entries.length === 0 && (
          <p className="text-sm text-ink-muted">No species identified in this window yet.</p>
        )}

        {entries?.map(([name, count]) => (
          <div key={name} className="flex items-center gap-3">
            <span className="w-28 shrink-0 truncate text-sm text-ink" title={name}>
              {name}
            </span>
            <SignalMeter value={(count / max) * 100} segments={16} tone="sky" className="flex-1" />
            <span className="w-7 shrink-0 text-right font-mono text-xs text-ink-muted">
              {count}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}
