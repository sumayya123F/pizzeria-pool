/** Bakery Bay's mark: a croissant on a little wave. Used on its website in town and in the bakery's header. */
export function BakeryMark({ size, label }: { size?: number; label?: string }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <circle cx="50" cy="50" r="46" fill="#FFE7C2" />
      <path d="M6 66q11-8 22 0t22 0 22 0 22 0v6a46 46 0 0 1-88 0z" fill="#7CC6E8" />
      <path d="M8 66q10-7 20 0t22 0 22 0 20 0" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <g stroke="#7A3E12" strokeWidth="2.6" strokeLinejoin="round">
        <path d="M22 54q-4-14 8-16l6 14z" fill="#D9963F" />
        <path d="M78 54q4-14-8-16l-6 14z" fill="#D9963F" />
        <path d="M30 38q6-10 14-10l4 24-12 2z" fill="#E7A94E" />
        <path d="M70 38q-6-10-14-10l-4 24 12 2z" fill="#E7A94E" />
        <path d="M42 28q8-6 16 0l-2 26h-12z" fill="#F2BE62" />
      </g>
      <path d="M46 34q4-2 8 0M45 42q5-2 10 0" stroke="#FFE3A8" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}
