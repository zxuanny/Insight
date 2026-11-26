/** Square mark: a slice of bread with a pat of butter. Decorative; the
 *  "LakuLaba" text next to it carries the name. */
export default function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="#8A4B23" />
      {/* Slice: a domed top (two arcs) over a straight-sided body */}
      <path
        d="M9.5 24.5v-8.1A4.6 4.6 0 0 1 8 13a4.8 4.8 0 0 1 4.3-4.8A6 6 0 0 1 16 7a6 6 0 0 1 3.7 1.2A4.8 4.8 0 0 1 24 13a4.6 4.6 0 0 1-1.5 3.4v8.1z"
        fill="#FAF6EE"
      />
      {/* Butter */}
      <rect x="12.5" y="15.5" width="7" height="4" rx="1.2" fill="#E9B949" />
    </svg>
  );
}
