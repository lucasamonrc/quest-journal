/** The one illustration: a folded paper map with a dotted route (DESIGN.md §6). */
export function FoldedMap({ className = "" }: { className?: string }) {
  return (
    <svg
      width="220"
      height="132"
      viewBox="0 0 220 132"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      aria-hidden="true"
      className={className}
    >
      {/* three panels, folded: alternating slants */}
      <path d="M20 22 76 10v100l-56 12Z" />
      <path d="M76 10l68 12v100l-68-12Z" fill="var(--color-rule)" fillOpacity=".5" />
      <path d="M144 22l56-12v100l-56 12Z" />
      {/* contour hints */}
      <path d="M30 52c10-4 20 2 30-3M32 86c12 3 22-4 34 0" strokeOpacity=".3" />
      <path d="M154 46c10 5 22-1 34 2M156 92c9-4 20 3 32-1" strokeOpacity=".3" />
      {/* dotted route across the folds */}
      <path
        d="M36 100c14-10 18-30 34-36s30 8 46 0 22-30 40-34 24 6 34-4"
        strokeDasharray="1.5 3.5"
        strokeLinecap="round"
        strokeWidth="1.4"
      />
      <circle cx="36" cy="100" r="3" fill="currentColor" stroke="none" />
      <path d="M186 22l6-6m0 6-6-6" strokeWidth="1.4" />
    </svg>
  );
}

/** Brand mark: a single folded panel with a waypoint. */
export function Mark() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      aria-hidden="true"
    >
      <path d="M2 4l4.5-1.5v12L2 16ZM6.5 2.5l5 1.5v12l-5-1.5ZM11.5 4 16 2.5v12L11.5 16Z" />
      <circle cx="9" cy="9" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}
