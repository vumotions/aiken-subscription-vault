/** "Vaughn" rendered as an extruded glass wordmark — a silver glass face over a
 *  dark 3D body (stacked shadows), the luxury mark getlayers uses. `size`
 *  scales it from the header brand (sm) to the oversized footer mark (xl). */
export function VaughnWordmark({
  className,
  size = "md",
}: {
  className?: string;
  size?: "sm" | "md" | "xl";
}) {
  return (
    <span
      className={`vaughn-word vaughn-word--${size} ${className ?? ""}`}
      data-text="Vaughn"
      aria-label="Vaughn"
    >
      Vaughn
    </span>
  );
}
