import { seededSeries } from "@/lib/utils";

interface SpectrogramTextureProps {
  seed: string;
  className?: string;
}

/**
 * Decorative, non-scientific spectrogram-like strip generated deterministically
 * from an event/species id. Purely atmospheric — evokes the log-Mel
 * spectrograms the model is actually trained on, without claiming to
 * represent real acoustic data.
 */
export function SpectrogramTexture({ seed, className }: SpectrogramTextureProps) {
  const bars = seededSeries(seed, 48);
  return (
    <svg
      viewBox="0 0 240 32"
      preserveAspectRatio="none"
      className={className}
      aria-hidden="true"
    >
      {bars.map((v, i) => (
        <rect
          key={i}
          x={i * 5}
          y={32 - v * 30 - 1}
          width={3}
          height={v * 30 + 1}
          rx={0.5}
          fill="currentColor"
        />
      ))}
    </svg>
  );
}
