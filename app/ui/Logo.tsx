/** LakuLaba mark: the engraved Nanyang kopi cup on its saucer. `size` is the
 *  height in px; the cup is about 1.46x as wide. Decorative: the "LakuLaba"
 *  text next to it carries the name. A light-line version is swapped in for
 *  the dark theme (see .logo-on-light / .logo-on-dark in globals.css). The
 *  favicon is app/icon.png. */
export const LOGO_RATIO = 1462 / 1003;

export default function Logo({ size = 34 }: { size?: number }) {
  const w = Math.round(size * LOGO_RATIO);
  return (
    <span className="relative block shrink-0" style={{ width: w, height: size }} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny static mark, no optimisation needed */}
      <img src="/brand/logo-cup.webp" alt="" width={w} height={size} className="logo-on-light block h-full w-full" draggable={false} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-cup-on-dark.webp" alt="" width={w} height={size} className="logo-on-dark block h-full w-full" draggable={false} />
    </span>
  );
}

/** "Laku" in dark brown + "Laba" in green (Fraunces bold) with a small line under it. */
export function Wordmark({ by, size = 21, showBy = true }: { by: string; size?: number; showBy?: boolean }) {
  return (
    <span className="block min-w-0">
      <span className="block whitespace-nowrap font-display font-bold leading-[1.05] tracking-[-0.01em]" style={{ fontSize: size }}>
        <span className="text-ink">Laku</span>
        <span className="text-gain">Laba</span>
      </span>
      {showBy && <span className="mt-[3px] block text-[11.5px] font-medium tracking-[0.04em] text-muted">{by}</span>}
    </span>
  );
}
