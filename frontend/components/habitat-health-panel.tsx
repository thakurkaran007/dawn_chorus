"use client";

export interface HabitatHealth {
  biological_activity_ratio: number | null; // 0-1
  bird_activity_ratio: number | null; // 0-1
  anthropogenic_noise_ratio: number | null; // 0-1
  biological_health_score: number | null; // 0-100
  biological_activity_stability_pct: number | null; // 0-100
}

interface HabitatHealthPanelProps {
  data: HabitatHealth | null;
  loading: boolean;
  // Window label ("24h", "7d", ...) just for the subhead — the ratios
  // themselves come pre-averaged from /api/stats/aggregate.
  window: string;
}

function pct(v: number | null, scale: 1 | 100 = 100): string {
  if (v == null) return "—";
  return `${Math.round(v * scale)}%`;
}

function Bar({ value, tone }: { value: number | null; tone: "moss" | "brick" | "ink" }) {
  const width = value == null ? 0 : Math.max(0, Math.min(100, Math.round(value * 100)));
  const fill =
    tone === "moss" ? "bg-moss" : tone === "brick" ? "bg-brick" : "bg-ink-muted";
  return (
    <div className="h-1.5 w-full rounded-full bg-moss-line/60">
      <div className={`h-1.5 rounded-full ${fill}`} style={{ width: `${width}%` }} />
    </div>
  );
}

function Metric({
  label,
  value,
  tone,
  hint,
}: {
  label: string;
  value: number | null;
  tone: "moss" | "brick" | "ink";
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <span className="text-xs text-ink-muted">{label}</span>
        <span className="font-mono text-sm text-ink">{pct(value)}</span>
      </div>
      <Bar value={value} tone={tone} />
      {hint && <p className="text-[11px] text-ink-muted">{hint}</p>}
    </div>
  );
}

// Score panel (health score + stability) alongside the raw ratios that
// feed into "health" — a low score is easier to act on when you can see
// whether it's the noise ratio or a lack of bird activity driving it.
export function HabitatHealthPanel({ data, loading, window }: HabitatHealthPanelProps) {
  if (loading && !data) {
    return (
      <div className="rounded-md border border-moss-line p-5">
        <div className="h-4 w-40 animate-pulse rounded bg-moss-line/60" />
        <div className="mt-4 h-24 animate-pulse rounded bg-moss-line/40" />
      </div>
    );
  }

  const healthScore = data?.biological_health_score ?? null;
  const stability = data?.biological_activity_stability_pct ?? null;

  return (
    <div className="rounded-md border border-moss-line p-5">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-medium text-ink">Habitat health</h3>
        <span className="font-mono text-[11px] text-ink-muted">avg over {window}</span>
      </div>

      <div className="mt-4 flex items-center gap-4">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-moss">
          <span className="font-mono text-lg text-ink">
            {healthScore == null ? "—" : Math.round(healthScore)}
          </span>
        </div>
        <div className="flex-1 space-y-1">
          <p className="text-xs text-ink-muted">
            Composite score from bio activity, bird activity, and noise.
          </p>
          <p className="text-xs text-ink-muted">
            Stability:{" "}
            <span className="font-mono text-ink">
              {stability == null ? "—" : `${stability}%`}
            </span>{" "}
            — consistency of biological activity across the window, not a trend.
          </p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Metric
          label="Biological activity"
          value={data?.biological_activity_ratio ?? null}
          tone="moss"
          hint="Share of soundscape that's biophony"
        />
        <Metric
          label="Bird activity"
          value={data?.bird_activity_ratio ?? null}
          tone="moss"
          hint="Share specifically from bird calls"
        />
        <Metric
          label="Anthropogenic noise"
          value={data?.anthropogenic_noise_ratio ?? null}
          tone="brick"
          hint="Share that's human-made noise"
        />
      </div>
    </div>
  );
}
