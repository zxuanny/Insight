import type { ReactNode } from "react";

const ACCENT = {
  brown: "border-t-crust",
  rise: "border-t-rise",
  green: "border-t-gain",
} as const;

/** One big number with a small label above and a note below. The coloured
 *  top edge says what kind of number it is. */
export default function Kpi({
  label,
  value,
  note,
  tone,
  accent = "brown",
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  tone?: "loss" | "gain";
  accent?: keyof typeof ACCENT;
}) {
  return (
    <div className={`card flex flex-col gap-1 border-t-4 px-5 py-4 ${ACCENT[accent]}`}>
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd
        className={`text-3xl font-semibold leading-tight tracking-tight ${
          tone === "loss" ? "text-loss" : tone === "gain" ? "text-gain" : ""
        }`}
      >
        {value}
      </dd>
      {note && <dd className="text-sm text-muted">{note}</dd>}
    </div>
  );
}
