import type { ReactNode } from "react";

/** Small flat product pictures from basic shapes, in the brand colours.
 *  Decorative: the product name is always shown next to them. */

const CRUST = "#8A4B23";
const CRUST_DARK = "#6E3A19";
const GOLD = "#D99A4E";
const GOLD_DARK = "#C27A3A";
const BUTTER = "#F2C14E";
const BUTTER_LIGHT = "#F8DA8A";
const CRUMB = "#F6E3C3";
const TAN = "#E3CDB4";
const CHOC = "#5E3317";
const CREAM = "#FAF6EE";

const Croissant = () => (
  <>
    <ellipse cx="8.6" cy="19.5" rx="3" ry="4.6" transform="rotate(-42 8.6 19.5)" fill={GOLD} />
    <ellipse cx="23.4" cy="19.5" rx="3" ry="4.6" transform="rotate(42 23.4 19.5)" fill={GOLD} />
    <ellipse cx="12.2" cy="17" rx="3.5" ry="5.4" transform="rotate(-22 12.2 17)" fill={GOLD_DARK} />
    <ellipse cx="19.8" cy="17" rx="3.5" ry="5.4" transform="rotate(22 19.8 17)" fill={GOLD_DARK} />
    <ellipse cx="16" cy="16" rx="4" ry="6.2" fill={GOLD} />
  </>
);

const EggTart = () => (
  <>
    <path d="M6 16h20l-2.5 8q-7.5 2.2-15 0z" fill={GOLD_DARK} />
    <ellipse cx="16" cy="16" rx="10" ry="3.4" fill={GOLD} />
    <ellipse cx="16" cy="15.8" rx="7.6" ry="2.4" fill={BUTTER} />
    <ellipse cx="13.4" cy="15.2" rx="2" ry="0.7" fill={BUTTER_LIGHT} />
  </>
);

const Muffin = () => (
  <>
    <path d="M8 17h16l-2 8H10z" fill={CRUST} />
    <path d="M12.3 17.5v7M16 17.5v7M19.7 17.5v7" stroke={CRUST_DARK} strokeWidth="1" />
    <path d="M7.2 17.5a8.8 7.5 0 0 1 17.6 0z" fill={CHOC} />
    <circle cx="12" cy="13" r="0.9" fill={CREAM} />
    <circle cx="16.8" cy="11.2" r="0.9" fill={CREAM} />
    <circle cx="20.2" cy="14.2" r="0.9" fill={CREAM} />
    <circle cx="14.8" cy="15.2" r="0.9" fill={CREAM} />
  </>
);

const Toast = () => (
  <>
    <path
      d="M9 25v-8.3A4.8 4.8 0 0 1 7.5 13 5 5 0 0 1 12 8a6.2 6.2 0 0 1 4-1.4A6.2 6.2 0 0 1 20 8a5 5 0 0 1 4.5 5 4.8 4.8 0 0 1-1.5 3.7V25z"
      fill={GOLD_DARK}
    />
    <rect x="10.8" y="11.2" width="10.4" height="12.3" rx="2" fill={CRUMB} />
    <rect x="10.8" y="15" width="10.4" height="3.6" fill="#B98A3A" />
    <rect x="13.6" y="14.2" width="4.8" height="2.6" rx="0.7" fill={BUTTER} />
  </>
);

const Bun = () => (
  <>
    <ellipse cx="16" cy="20.5" rx="10" ry="5.5" fill={GOLD_DARK} />
    <ellipse cx="16" cy="18.5" rx="9.2" ry="5.8" fill={GOLD} />
    <path
      d="M10.5 16 16 12.4l5.5 3.6-2 1.5v2q-.75.9-1.5 0v-1.7h-4v1.2q-.7.8-1.4 0v-1.6z"
      fill={BUTTER}
    />
  </>
);

/** Half-moon curry puff with a crimped edge. */
function Puff() {
  const crimps: ReactNode[] = [];
  for (let a = 196; a <= 344; a += 18.5) {
    const r = (a * Math.PI) / 180;
    crimps.push(
      <circle key={a} cx={(16 + 11 * Math.cos(r)).toFixed(2)} cy={(22 + 11 * Math.sin(r)).toFixed(2)} r="1.7" fill={GOLD_DARK} />,
    );
  }
  return (
    <>
      <path d="M5 22a11 11 0 0 1 22 0z" fill={GOLD} />
      {crimps}
      <rect x="5" y="21.2" width="22" height="2" rx="1" fill={GOLD_DARK} />
      <path d="M13 16.5l1.8 1.2M17.5 15.5l1.6 1.3" stroke={GOLD_DARK} strokeWidth="1.2" strokeLinecap="round" />
    </>
  );
}

const Cup = () => (
  <>
    <path d="M10.4 13h11.2l-1.1 12h-9z" fill={GOLD_DARK} />
    <path d="M10 9.5h12l-.4 3.7H10.4z" fill={CRUMB} />
    <rect x="9.3" y="8" width="13.4" height="1.8" rx="0.9" fill={CRUST} />
    <path d="M12.5 17h7" stroke={GOLD} strokeWidth="1" strokeLinecap="round" />
  </>
);

/** Covered plate, for products without a picture of their own. */
const Generic = () => (
  <>
    <path d="M8 22a8 8 0 0 1 16 0z" fill={TAN} />
    <circle cx="16" cy="13" r="1.5" fill={CRUST} />
    <rect x="6" y="22" width="20" height="2.2" rx="1.1" fill={CRUST} />
  </>
);

const BY_ID: Record<string, () => ReactNode> = {
  "prd-croissant": Croissant,
  "prd-eggtart": EggTart,
  "prd-muffin": Muffin,
  "prd-kayatoast": Toast,
  "prd-cheesebun": Bun,
  "prd-chickenpuff": Puff,
  "prd-tehtarik": Cup,
};

export default function ProductIcon({ productId, size = 30 }: { productId: string; size?: number }) {
  // Plain functions returning SVG shapes (no hooks), so they are called directly.
  const shape = (BY_ID[productId] ?? Generic)();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
      className="shrink-0 rounded-md bg-crust-soft"
    >
      {shape}
    </svg>
  );
}
