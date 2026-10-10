import { cn } from "@/lib/utils";

export function StatusPulse({ online }: { online: boolean }) {
  return (
    <span className="relative inline-flex h-2.5 w-2.5">
      {online && (
        <span className="absolute inline-flex h-full w-full animate-pulse-ring rounded-full bg-moss" />
      )}
      <span
        className={cn(
          "relative inline-flex h-2.5 w-2.5 rounded-full",
          online ? "bg-moss" : "bg-brick"
        )}
      />
    </span>
  );
}
