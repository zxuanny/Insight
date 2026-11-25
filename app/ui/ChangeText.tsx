/** ▲ 2.4% in red (price rise), ▼ 1.3% in green (price drop), "no change" in grey.
 *  Screen readers hear "up 2.4%" / "down 1.3%". */
export default function ChangeText({
  pct,
  title,
  className = "",
}: {
  pct: number | null | undefined;
  title?: string;
  className?: string;
}) {
  if (pct === null || pct === undefined) return <span className={`text-muted ${className}`}>—</span>;
  const rounded = Math.round(pct * 10) / 10;
  if (rounded === 0) {
    return (
      <span title={title} className={`text-muted ${className}`}>
        no change
      </span>
    );
  }
  const up = rounded > 0;
  return (
    <span title={title} className={`whitespace-nowrap font-medium ${up ? "text-loss" : "text-gain"} ${className}`}>
      <span aria-hidden="true" className="mr-1 text-[0.7em]">
        {up ? "▲" : "▼"}
      </span>
      <span className="sr-only">{up ? "up " : "down "}</span>
      {Math.abs(rounded).toFixed(1)}%
    </span>
  );
}
