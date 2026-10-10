import { DeviceCard } from "@/components/device-card";
import { Skeleton } from "@/components/ui/skeleton";
import type { DeviceStatus } from "@/lib/api";

export function DeviceRow({
  devices,
  loading,
}: {
  devices: DeviceStatus[] | null;
  loading: boolean;
}) {
  return (
    <section className="mx-auto max-w-6xl px-6 py-8">
      <h2 className="font-mono text-xs uppercase tracking-widest text-ink-muted">
        Field devices
      </h2>
      <div className="scroll-quiet mt-3 flex gap-3 overflow-x-auto pb-2">
        {loading && !devices
          ? Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-[148px] w-[220px] shrink-0" />
            ))
          : null}

        {devices && devices.length === 0 && (
          <p className="text-sm text-ink-muted">
            No devices have registered with the collector yet.
          </p>
        )}

        {devices?.map((d) => (
          <DeviceCard key={d.device_id} device={d} />
        ))}
      </div>
    </section>
  );
}
