import { LOW_MARGIN_PCT } from "@/lib/costing/calc";

/** Margin % as a small tinted pill: light red below target, light green at or
 *  above it, grey when there is no selling price. */
export default function MarginPill({
  value,
  size = "sm",
}: {
  value: number | null;
  size?: "sm" | "lg";
}) {
  const sizing = size === "lg" ? "px-2.5 py-0.5 text-base" : "px-2 py-0.5 text-sm";
  if (value === null) {
    return <span className={`inline-block rounded-full bg-line font-semibold text-muted ${sizing}`}>—</span>;
  }
  const low = value < LOW_MARGIN_PCT;
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full font-semibold ${sizing} ${
        low ? "bg-loss-soft text-loss" : "bg-gain-soft text-gain-strong"
      }`}
    >
      {value.toFixed(1)}%<span className="sr-only">{low ? `, below ${LOW_MARGIN_PCT}%` : ""}</span>
    </span>
  );
}
