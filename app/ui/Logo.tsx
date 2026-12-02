/** LakuLaba mark, drawn like the prototype's markInner(): brown rounded
 *  square, cream cup, green rising arrow. Decorative; the "LakuLaba" text next
 *  to it carries the name. The same drawing is app/icon.svg (the favicon). */
function MarkInner() {
  return (
    <>
      <rect width="48" height="48" rx="12" fill="#8b4a24" />
      <path d="M12 25h20v5.5a9 9 0 0 1-9 9h-2a9 9 0 0 1-9-9z" fill="#f9f4ec" />
      <path d="M32 27.5h1.4a3.6 3.6 0 0 1 0 7.2h-2.6" fill="none" stroke="#f9f4ec" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M13 19l7-5.5 5 3.5 10-9M29.5 8H35v5.5" fill="none" stroke="#8fe0ad" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </>
  );
}

const CUP_INNER = "<ellipse cx=\"100\" cy=\"141\" rx=\"76\" ry=\"8.5\" fill=\"#D4A367\"/><path d=\"M150 80C182 74 182 118 142 117\" fill=\"none\" stroke=\"#FAF5EC\" stroke-width=\"10\" stroke-linecap=\"round\"/><path d=\"M38 64C40 104 62 132 96 132C130 132 152 104 154 64Z\" fill=\"#FAF5EC\"/><path d=\"M0 0C-8.3 -6.5 -8.3 -20.8 0 -26.0C8.3 -20.8 8.3 -6.5 0 0Z\" transform=\"translate(94.0 117.0) rotate(-70.0)\" fill=\"#2F5D46\"/><path d=\"M0 0C-8.3 -6.5 -8.3 -20.8 0 -26.0C8.3 -20.8 8.3 -6.5 0 0Z\" transform=\"translate(98.0 117.0) rotate(70.0)\" fill=\"#2F5D46\"/><circle cx=\"96.0\" cy=\"87.0\" r=\"9.5\" fill=\"#2F5D46\" stroke=\"#FAF5EC\" stroke-width=\"2\"/><circle cx=\"107.4\" cy=\"95.3\" r=\"9.5\" fill=\"#2F5D46\" stroke=\"#FAF5EC\" stroke-width=\"2\"/><circle cx=\"103.1\" cy=\"108.7\" r=\"9.5\" fill=\"#2F5D46\" stroke=\"#FAF5EC\" stroke-width=\"2\"/><circle cx=\"88.9\" cy=\"108.7\" r=\"9.5\" fill=\"#2F5D46\" stroke=\"#FAF5EC\" stroke-width=\"2\"/><circle cx=\"84.6\" cy=\"95.3\" r=\"9.5\" fill=\"#2F5D46\" stroke=\"#FAF5EC\" stroke-width=\"2\"/><circle cx=\"96\" cy=\"99\" r=\"6.5\" fill=\"#FAF5EC\"/><circle cx=\"96\" cy=\"99\" r=\"2.8\" fill=\"#B87A45\"/><ellipse cx=\"96\" cy=\"64\" rx=\"58\" ry=\"9\" fill=\"#FAF5EC\"/><ellipse cx=\"96\" cy=\"65\" rx=\"48\" ry=\"5\" fill=\"#4A2C1A\"/>";

/** Sign-in page mark: a kopitiam cup with a green peony, on the same brown tile. */
function CupMarkInner() {
  return (
    <>
      <rect width="48" height="48" rx="12" fill="#8b4a24" />
      <g transform="translate(3.3 2.1) scale(.205)" dangerouslySetInnerHTML={{ __html: CUP_INNER }} />
    </>
  );
}

export default function Logo({ size = 34, cup = false }: { size?: number; cup?: boolean }) {
  return (
    <svg className="block shrink-0" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      {cup ? <CupMarkInner /> : <MarkInner />}
    </svg>
  );
}

/** "Laku" in dark brown + "Laba" in green (Fraunces bold) with a small line under it. */
export function Wordmark({ by, size = 21, showBy = true }: { by: string; size?: number; showBy?: boolean }) {
  return (
    <span className="block min-w-0">
      <span className="block whitespace-nowrap font-display font-bold leading-[1.05] tracking-[-0.01em]" style={{ fontSize: size }}>
        <span className="text-espresso">Laku</span>
        <span className="text-gain">Laba</span>
      </span>
      {showBy && <span className="mt-[3px] block text-[11.5px] font-medium tracking-[0.04em] text-muted">{by}</span>}
    </span>
  );
}
