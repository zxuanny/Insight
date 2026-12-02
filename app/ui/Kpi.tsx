import type { ReactNode } from "react";

const ACCENT = {
  brown: "border-t-crust",
  rise: "border-t-rise",
  red: "border-t-rise",
  green: "border-t-gain",
  amber: "border-t-butter",
} as const;

/** One big number with a small label above and a note below, like the
 *  prototype's .kpi. The coloured top edge says what kind of number it is. */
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
    <div className={`card flex flex-col gap-0.5 border-t-[3px] px-[18px] py-3.5 max-[760px]:px-3.5 max-[760px]:py-3 ${ACCENT[accent]}`}>
      <dt className="text-[13px] font-medium text-muted">{label}</dt>
      <dd
        className={`text-[25px] font-semibold leading-tight tracking-[-0.01em] [overflow-wrap:anywhere] max-[760px]:text-[21px] ${
          tone === "loss" ? "text-loss" : tone === "gain" ? "text-gain" : ""
        }`}
      >
        {value}
      </dd>
      {note && <dd className="text-[12.5px] text-muted [overflow-wrap:anywhere]">{note}</dd>}
    </div>
  );
}
