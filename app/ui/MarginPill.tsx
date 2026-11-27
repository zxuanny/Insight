/** Margin % as a small tinted pill: light red below the healthy margin
 *  target, light green at or above it, grey when the margin is unknown (no
 *  selling price or no recipe). */
export default function MarginPill({
  value,
  target,
  size = "sm",
  belowText,
}: {
  value: number | null;
  /** Healthy margin target in % (marginTarget(state)). */
  target: number;
  size?: "sm" | "lg";
  /** Screen-reader text after a low margin; default ", below 65%". */
  belowText?: string;
}) {
  const sizing = size === "lg" ? "px-2.5 py-0.5 text-base" : "px-2 py-0.5 text-sm";
  if (value === null) {
    return <span className={`inline-block rounded-full bg-line font-semibold text-muted ${sizing}`}>—</span>;
  }
  const low = value < target;
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full font-semibold ${sizing} ${
        low ? "bg-loss-soft text-loss" : "bg-gain-soft text-gain-strong"
      }`}
    >
      {value.toFixed(1)}%<span className="sr-only">{low ? (belowText ?? `, below ${target}%`) : ""}</span>
    </span>
  );
}
