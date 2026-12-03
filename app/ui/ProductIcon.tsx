import type { ReactNode } from "react";

/** Small flat pictures of Malaysian dishes and drinks from basic shapes, in
 *  the brand colours plus a few food accents. Decorative: the product name is
 *  always shown next to them. */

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
const RICE = "#FFFFFF";
const SAMBAL = "#B8432F";
const PRAWN = "#E07A4F";
const LEAF = "#5E8B4A";
const LEAF_LIGHT = "#A9C98A";
const CURRY = "#C0702E";
const ICE = "#FFFFFF";

/** Shared plate the dishes sit on. */
const Plate = () => <ellipse cx="16" cy="21.5" rx="12.8" ry="5.4" fill={CREAM} stroke={TAN} strokeWidth="1.2" />;

/** Dome of steamed rice. */
const RiceMound = ({ cx = 12, fill = RICE }: { cx?: number; fill?: string }) => (
  <path d={`M${cx - 6} 21.2q${6} -10.5 ${12} 0z`} fill={fill} stroke={TAN} strokeWidth="0.6" />
);

const Cucumber = ({ x, y }: { x: number; y: number }) => (
  <circle cx={x} cy={y} r="1.5" fill={LEAF_LIGHT} stroke={LEAF} strokeWidth="0.7" />
);

const HalfEgg = ({ x, y }: { x: number; y: number }) => (
  <>
    <ellipse cx={x} cy={y} rx="2.4" ry="1.6" fill={RICE} stroke={TAN} strokeWidth="0.5" />
    <circle cx={x} cy={y} r="1" fill={BUTTER} />
  </>
);

const Drumstick = ({ x, y, fill = CRUST }: { x: number; y: number; fill?: string }) => (
  <>
    <path d={`M${x + 2.6} ${y - 2.4}l2.4 -2.4`} stroke={CREAM} strokeWidth="1.7" strokeLinecap="round" />
    <circle cx={x + 5.4} cy={y - 5.2} r="1.1" fill={CREAM} />
    <ellipse cx={x} cy={y} rx="4.3" ry="3.2" transform={`rotate(-40 ${x} ${y})`} fill={fill} />
  </>
);

/** Nasi lemak bungkus: banana leaf pyramid with a paper band. */
const NasiLemakBungkus = () => (
  <>
    <path d="M5.5 25 16 6.5 26.5 25z" fill={LEAF} />
    <path d="M16 6.5 13.2 25" stroke="#476B37" strokeWidth="0.9" />
    <path d="M8.6 19.6h14.8l2.1 3.7H6.5z" fill={CRUMB} />
    <path d="M10.5 21.4h11" stroke={SAMBAL} strokeWidth="0.9" strokeLinecap="round" />
  </>
);

const NasiLemakAyam = () => (
  <>
    <Plate />
    <RiceMound cx={11.5} />
    <ellipse cx="17.2" cy="23.6" rx="2.8" ry="1.4" fill={SAMBAL} />
    <Cucumber x={7.6} y={23.2} />
    <HalfEgg x={12.4} y={24.3} />
    <Drumstick x={20.8} y={18.6} />
  </>
);

/** Smashed fried chicken under sambal, with rice and tempe. */
const Penyet = () => (
  <>
    <Plate />
    <RiceMound cx={10.5} />
    <path d="M15 21.5q1-6 6.5-6.4 5 .5 5.3 4.6-.4 3.6-5.6 3.9-5.6.2-6.2-2.1z" fill={CRUST} />
    <path d="M17.6 18.3q3-2.4 6.2-.6-.9 2.6-3.6 2.7-2.4 0-2.6-2.1z" fill={SAMBAL} />
    <rect x="8" y="22" width="3.6" height="2.4" rx="0.6" fill={GOLD} />
  </>
);

/** Fried rice: a coloured mound with flecks. */
const FriedRice = ({ fill, flecks }: { fill: string; flecks: string[] }) => (
  <>
    <Plate />
    <path d="M6.5 21.5q9.5-12 19 0z" fill={fill} />
    {[
      [11, 18.2],
      [14.8, 15.8],
      [18.6, 17.4],
      [21.4, 19.8],
      [13, 20.2],
      [17, 20],
    ].map(([x, y], i) => (
      <circle key={i} cx={x} cy={y} r="0.9" fill={flecks[i % flecks.length]} />
    ))}
  </>
);

/** Rice with ayam kari and curry gravy poured over. */
const Kandar = () => (
  <>
    <Plate />
    <RiceMound cx={12} />
    <path d="M8.5 21.4q2-3.4 7-3.2 5.8.3 9 2.6-1.6 2.8-8 3-6.6 0-8-2.4z" fill={CURRY} />
    <ellipse cx="19.6" cy="19.8" rx="3.4" ry="2.4" fill={CRUST} />
    <HalfEgg x={11.4} y={22.4} />
  </>
);

/** Fried noodles on a plate: wavy strands over a mound. */
const FriedNoodles = ({ base, strand, wide = false }: { base: string; strand: string; wide?: boolean }) => (
  <>
    <Plate />
    <path d="M6.8 21.5q9.2-11 18.4 0z" fill={base} />
    {[15.2, 17.8, 20.2].map((y) => (
      <path
        key={y}
        d={`M${9 + (20.2 - y) * 0.6} ${y}q1.6-1.6 3.2 0t3.2 0 3.2 0 3.2 0`}
        fill="none"
        stroke={strand}
        strokeWidth={wide ? 1.6 : 0.9}
        strokeLinecap="round"
      />
    ))}
  </>
);

const MeeGoreng = () => (
  <>
    <FriedNoodles base="#C2662F" strand={BUTTER_LIGHT} />
    <path d="M21.5 23.8l3.4-1.4a2.6 2.6 0 0 1-3.4 1.4z" fill={LEAF_LIGHT} stroke={LEAF} strokeWidth="0.6" />
  </>
);

const KueyTeow = () => (
  <>
    <FriedNoodles base="#8F5328" strand={CRUMB} wide />
    <path d="M20.5 17.6a2.4 2.4 0 1 1 3.6 2.4" fill="none" stroke={PRAWN} strokeWidth="1.6" strokeLinecap="round" />
  </>
);

/** Mee rebus: a bowl of thick sweet potato gravy with egg and lime. */
const MeeRebus = () => (
  <>
    <path d="M4.5 15.5h23q-1 9.5-11.5 9.8Q5.5 25 4.5 15.5z" fill={CRUST} />
    <ellipse cx="16" cy="15.5" rx="11.5" ry="3.3" fill={CURRY} />
    <path d="M9 15.6q1.6-1.2 3.2 0t3.2 0 3.2 0 3.2 0" fill="none" stroke={BUTTER_LIGHT} strokeWidth="0.9" strokeLinecap="round" />
    <HalfEgg x={13} y={14.6} />
    <circle cx="20" cy="14.6" r="1.4" fill={LEAF_LIGHT} stroke={LEAF} strokeWidth="0.6" />
  </>
);

/** Ayam goreng berempah: crispy fried chicken with spice crumbs. */
const AyamGoreng = () => (
  <>
    <Plate />
    <Drumstick x={14.5} y={19.6} fill={GOLD_DARK} />
    {[
      [11.4, 19.4],
      [14, 21.6],
      [16.6, 18.2],
      [13.2, 17.4],
      [8.6, 23.4],
      [21, 23.6],
      [23.6, 22.4],
    ].map(([x, y], i) => (
      <circle key={i} cx={x} cy={y} r="0.75" fill={i < 4 ? CRUST_DARK : GOLD} />
    ))}
  </>
);

/** Sambal udang: prawns in red sambal. */
const SambalUdang = () => (
  <>
    <Plate />
    <path d="M7.5 21.4q2-5 8.5-5.2 7 0 9 4.6-1.2 3.4-8.6 3.6-7.6 0-8.9-3z" fill={SAMBAL} />
    {[
      [12, 18.6],
      [18.4, 18.2],
      [15.2, 21.4],
    ].map(([x, y], i) => (
      <path
        key={i}
        d={`M${x} ${y}a2.6 2.6 0 1 1 3.9 2.3`}
        fill="none"
        stroke={PRAWN}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    ))}
  </>
);

/** Telur dadar: a round omelette with chilli and onion bits. */
const TelurDadar = () => (
  <>
    <Plate />
    <path d="M7.6 20.4q.6-4.6 8.4-4.8 8 .1 8.4 4.6-.4 3.8-8.4 4-8 0-8.4-3.8z" fill={BUTTER} />
    <path d="M9.4 19.6q3-2.4 6.6-2.4" fill="none" stroke={BUTTER_LIGHT} strokeWidth="1.2" strokeLinecap="round" />
    {[
      [12, 21.2, SAMBAL],
      [16.6, 19.2, LEAF],
      [19.4, 21.6, SAMBAL],
      [14.4, 22.6, LEAF],
      [21, 19.4, GOLD_DARK],
    ].map(([x, y, c], i) => (
      <circle key={i} cx={x as number} cy={y as number} r="0.75" fill={c as string} />
    ))}
  </>
);

/** Sayur kangkung belacan: stir-fried greens with chilli. */
const Kangkung = () => (
  <>
    <Plate />
    {[
      [11, 18.4, -30],
      [15.6, 16.8, 10],
      [20.4, 18.6, 35],
      [13.4, 21, -10],
      [18.6, 21.4, 20],
    ].map(([x, y, r], i) => (
      <ellipse key={i} cx={x} cy={y} rx="4" ry="1.7" transform={`rotate(${r} ${x} ${y})`} fill={i % 2 ? LEAF : "#476B37"} />
    ))}
    <path d="M9 22.6l6-3.4M17 22.8l5.2-4" stroke={LEAF_LIGHT} strokeWidth="0.8" strokeLinecap="round" />
    <circle cx="16.4" cy="19.4" r="0.8" fill={SAMBAL} />
    <circle cx="21.6" cy="21.4" r="0.8" fill={SAMBAL} />
  </>
);

/** Tempe goreng: golden fried slices with soya beans showing. */
const Tempe = () => (
  <>
    <Plate />
    {[
      [7.6, 17.4, -8],
      [13.2, 15.8, 4],
      [18.6, 17.2, 12],
    ].map(([x, y, r], i) => (
      <g key={i} transform={`rotate(${r} ${x + 3} ${y + 2.6})`}>
        <rect x={x} y={y} width="6" height="5.4" rx="0.8" fill={GOLD} stroke={GOLD_DARK} strokeWidth="0.6" />
        <circle cx={x + 1.8} cy={y + 1.6} r="0.6" fill={CRUMB} />
        <circle cx={x + 4} cy={y + 2.8} r="0.6" fill={CRUMB} />
        <circle cx={x + 2.2} cy={y + 3.9} r="0.6" fill={CRUMB} />
      </g>
    ))}
  </>
);

/** A tall glass: liquid, an optional frothy top, ice and a straw. */
const Glass = ({
  liquid,
  top,
  ice = false,
  straw,
  garnish,
}: {
  liquid: string;
  top?: string;
  ice?: boolean;
  straw?: string;
  garnish?: ReactNode;
}) => (
  <>
    {straw && <path d="M18.6 11.5 21.6 4.5" stroke={straw} strokeWidth="1.4" strokeLinecap="round" />}
    <path d="M9.6 7.5h12.8l-1.7 17.6a1.6 1.6 0 0 1-1.6 1.4h-6.2a1.6 1.6 0 0 1-1.6-1.4z" fill={CREAM} stroke={TAN} strokeWidth="0.9" />
    <path d="M10.3 11.2h11.4l-1.4 13.8a1.2 1.2 0 0 1-1.2 1.1h-6.2a1.2 1.2 0 0 1-1.2-1.1z" fill={liquid} />
    {top && <path d="M10.3 11.2h11.4l-.25 2.6H10.55z" fill={top} />}
    {ice && (
      <>
        <rect x="12" y="14.4" width="3.4" height="3.4" rx="0.7" fill={ICE} opacity="0.55" transform="rotate(-12 13.7 16.1)" />
        <rect x="16.4" y="16.2" width="3.4" height="3.4" rx="0.7" fill={ICE} opacity="0.55" transform="rotate(14 18.1 17.9)" />
      </>
    )}
    {garnish}
  </>
);

const TehTarik = () => <Glass liquid="#C98A4B" top={CRUMB} />;
const Bandung = () => <Glass liquid="#E393A9" top="#F6CFD9" ice straw={CRUST} />;
const MiloAis = () => <Glass liquid={CHOC} top="#8A5A35" ice straw={GOLD} />;
const LimauAis = () => (
  <Glass
    liquid="#E7DE97"
    ice
    straw={LEAF}
    garnish={
      <>
        <circle cx="22" cy="8.6" r="3" fill={LEAF_LIGHT} stroke={LEAF} strokeWidth="0.8" />
        <path d="M22 5.9v5.4M19.3 8.6h5.4" stroke={LEAF} strokeWidth="0.5" />
      </>
    }
  />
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
  // Sample restaurant
  "prd-nlbiasa": NasiLemakBungkus,
  "prd-nlayam": NasiLemakAyam,
  "prd-penyet": Penyet,
  "prd-ngkampung": () => <FriedRice fill={GOLD} flecks={[SAMBAL, LEAF, CRUST]} />,
  "prd-ngcina": () => <FriedRice fill={BUTTER_LIGHT} flecks={[BUTTER, LEAF, CRUST]} />,
  "prd-kandar": Kandar,
  "prd-meegoreng": MeeGoreng,
  "prd-meerebus": MeeRebus,
  "prd-kueyteow": KueyTeow,
  "prd-ayamberempah": AyamGoreng,
  "prd-sambaludang": SambalUdang,
  "prd-telurdadar": TelurDadar,
  "prd-kangkung": Kangkung,
  "prd-tempe": Tempe,
  "prd-tehtarik": TehTarik,
  "prd-bandung": Bandung,
  "prd-miloais": MiloAis,
  "prd-limauais": LimauAis,
  // Sample franchise outlet
  "fr-p-penyet": Penyet,
  "fr-p-nlayam": NasiLemakAyam,
  "fr-p-nlbiasa": NasiLemakBungkus,
  "fr-p-ayam": AyamGoreng,
  "fr-p-tempe": Tempe,
  "fr-p-tehtarik": TehTarik,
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
