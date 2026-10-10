import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DetectionCard } from "@/components/detection-card";
import type { RecentEvent } from "@/lib/api";

export function LiveFeed({
  events,
  loading,
}: {
  events: RecentEvent[] | null;
  loading: boolean;
}) {
  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle>Live detections</CardTitle>
        <CardDescription>Most recent events across the selected devices.</CardDescription>
      </CardHeader>
      <div className="scroll-quiet max-h-[520px] overflow-y-auto px-5 pb-5">
        {loading && !events && (
          <div className="space-y-2.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-[84px] rounded-lg" />
            ))}
          </div>
        )}

        {events && events.length === 0 && (
          <p className="rounded-lg border border-dashed border-moss-line p-6 text-center text-sm text-ink-muted">
            Waiting for the first detection. Once a device reports in, it will
            appear here within seconds.
          </p>
        )}

        <ul className="space-y-2.5">
          {events?.map((e) => (
            <DetectionCard key={e.event_id} event={e} />
          ))}
        </ul>
      </div>
    </Card>
  );
}
