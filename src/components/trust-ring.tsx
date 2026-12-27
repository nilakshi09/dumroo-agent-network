import { MIN_TRUST } from "@/core/limits";

const RADIUS = 20;
const LENGTH = 2 * Math.PI * RADIUS;

/** Trust out of 100. Turns red once an agent is too distrusted to be hired. */
export function TrustRing({
  trust,
  size = "md",
}: {
  trust: number;
  size?: "md" | "lg";
}) {
  const low = trust <= MIN_TRUST;
  return (
    <span
      role="img"
      aria-label={`Trust ${trust} out of 100${low ? ", too low to be hired" : ""}`}
      className={`relative inline-grid shrink-0 place-items-center ${size === "lg" ? "size-24" : "size-12"}`}
    >
      <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle
          cx="24"
          cy="24"
          r={RADIUS}
          fill="none"
          strokeWidth="3"
          className="stroke-line"
        />
        <circle
          cx="24"
          cy="24"
          r={RADIUS}
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={LENGTH}
          strokeDashoffset={LENGTH * (1 - trust / 100)}
          className={`transition-[stroke-dashoffset] duration-700 ${low ? "stroke-bad" : "stroke-accent"}`}
        />
      </svg>
      <span
        aria-hidden
        className={`font-medium tabular-nums ${size === "lg" ? "text-2xl" : "text-xs"}`}
      >
        {trust}
      </span>
    </span>
  );
}
