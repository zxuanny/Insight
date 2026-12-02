/** LakuLaba mark: brown rounded square, cream cup, green rising arrow.
 *  Decorative; the "LakuLaba" text next to it carries the name. The same
 *  drawing is app/icon.svg (the favicon). */
export default function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="#8A4B23" />
      {/* Cup and handle */}
      <path d="M8.5 15h12.5l-1.3 8.2a2.4 2.4 0 0 1-2.4 2H12.2a2.4 2.4 0 0 1-2.4-2z" fill="#FAF6EE" />
      <path d="M21.2 16.8h1.2a2.6 2.6 0 0 1 0 5.2h-1.9" fill="none" stroke="#FAF6EE" strokeWidth="1.8" strokeLinecap="round" />
      {/* Rising arrow */}
      <path d="M9 11.5l4.2-3.7 3 2.3 6.3-5.3" fill="none" stroke="#7BD389" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19.2 4.8h3.6v3.6" fill="none" stroke="#7BD389" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** "Laku" in dark brown + "Laba" in green, Fraunces, with a small line under it. */
export function Wordmark({ by }: { by: string }) {
  return (
    <span className="flex flex-col">
      <span className="font-display text-[1.375rem] font-semibold leading-none tracking-tight">
        <span className="text-espresso">Laku</span>
        <span className="text-gain">Laba</span>
      </span>
      <span className="mt-1 text-[0.6875rem] leading-none text-muted">{by}</span>
    </span>
  );
}
