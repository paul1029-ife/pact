/**
 * Design tokens for places CSS variables can't reach, such as generated share
 * images (Satori renders without the stylesheet). Values mirror the
 * primitives in tokens.css; keep the two in sync.
 */
export const palette = {
  bg: "#07080c", // --p-ink-950
  panel: "#11141c", // --p-ink-850
  line: "#212634", // --p-ink-700
  text: "#f5f6fa", // --p-ink-50
  muted: "#a3a9bd", // --p-ink-300
  subtle: "#828aa3", // --p-ink-400
  violet: "#8b63ff", // --p-violet-500
  teal: "#3ddbc0", // --p-teal-400
  danger: "#ffa3a3", // --p-red-300
  warning: "#ffd48a", // --p-amber-300
  glow: "rgba(139,99,255,.28)", // --p-violet-500 at 28%
} as const;

/** Share-image layout (1200×630 canvas, in px). */
export const og = { width: 1200, height: 630, padX: 64, padY: 56, gap: 16, mark: 40 } as const;
