// Shared helpers for the habitat health indicators (biological activity
// ratio, bird activity ratio, anthropogenic noise ratio, biological health
// score). The ratios themselves are computed on the Pi from the raw audio
// segment and just get persisted as-is — the one thing that genuinely needs
// computing server-side is *stability*, since that's a property of a series
// of events, not any single one.

export interface StabilitySummary {
  // Mean of the ratio across the sample, or null if there was nothing to average.
  mean: number | null;
  // 0-100: how consistent the ratio has been across the sample. Higher means
  // steadier biological activity; a sharp drop usually means something
  // (a storm, a disturbance, equipment trouble) is worth a look.
  stabilityPct: number | null;
  sampleSize: number;
}

/**
 * Coefficient-of-variation based stability score. A CoV of 0 (every sample
 * identical) maps to 100% stable; a CoV of 1 or more (stdev as large as the
 * mean itself) maps to 0% stable. This intentionally ignores the *direction*
 * of change — a steadily rising activity ratio and a steadily falling one
 * are both "stable" in this sense; it's meant to flag erratic swings, not
 * trends, which the hourly activity chart already shows.
 */
export function summarizeStability(values: (number | null | undefined)[]): StabilitySummary {
  const clean = values.filter((v): v is number => v != null && !Number.isNaN(v));

  if (clean.length === 0) {
    return { mean: null, stabilityPct: null, sampleSize: 0 };
  }

  const mean = clean.reduce((a, b) => a + b, 0) / clean.length;

  if (clean.length < 2) {
    // Can't measure variation from a single sample.
    return { mean, stabilityPct: null, sampleSize: clean.length };
  }

  if (mean === 0) {
    // Every sample was exactly zero — perfectly "stable" at zero activity,
    // but not worth dressing up as a meaningful score.
    return { mean: 0, stabilityPct: null, sampleSize: clean.length };
  }

  const variance = clean.reduce((sum, v) => sum + (v - mean) ** 2, 0) / clean.length;
  const coefficientOfVariation = Math.sqrt(variance) / mean;
  const stabilityPct = Math.round(Math.max(0, Math.min(1, 1 - coefficientOfVariation)) * 100);

  return { mean, stabilityPct, sampleSize: clean.length };
}

/** Plain arithmetic mean, ignoring nulls/undefined/NaN. Returns null if nothing to average. */
export function meanOf(values: (number | null | undefined)[]): number | null {
  const clean = values.filter((v): v is number => v != null && !Number.isNaN(v));
  if (clean.length === 0) return null;
  return clean.reduce((a, b) => a + b, 0) / clean.length;
}
