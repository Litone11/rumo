/** Things-style project icon: a ring that fills in as tasks get done */
export function ProgressRing({ color, value, size = 16 }: { color: string; value: number; size?: number }) {
  const radius = 6
  const circumference = 2 * Math.PI * radius
  return (
    <svg aria-hidden="true" className="progress-ring" height={size} viewBox="0 0 16 16" width={size}>
      <circle cx="8" cy="8" fill="none" r="7" stroke={color} strokeWidth="1.5" />
      {value > 0 && (
        <circle
          cx="8"
          cy="8"
          fill="none"
          r={radius / 2}
          stroke={color}
          strokeDasharray={`${(circumference / 2) * value} ${circumference}`}
          strokeWidth={radius}
          transform="rotate(-90 8 8)"
        />
      )}
    </svg>
  )
}
