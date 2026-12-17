/**
 * The four-point spark used to mark anything new or generated.
 *
 * Carries the structural accent rather than the action accent: it is a label,
 * not a call to action, and tinting it with the same colour as the buttons
 * makes every sparked item look clickable.
 */
export function Spark({ className }: { className?: string }) {
  return (
    <svg
      className={["lx-spark", className].filter(Boolean).join(" ")}
      viewBox="0 0 16 16"
      aria-hidden
      focusable="false"
    >
      <path
        d="M8 0.8c.52 2.84 1.5 4.6 3.2 5.3 1.7.7 2.6.9 4 .9-2.84.52-4.6 1.5-5.3 3.2-.7 1.7-.9 2.6-.9 4-.52-2.84-1.5-4.6-3.2-5.3-1.7-.7-2.6-.9-4-.9 2.84-.52 4.6-1.5 5.3-3.2.7-1.7.9-2.6.9-4Z"
        fill="currentColor"
      />
    </svg>
  )
}
