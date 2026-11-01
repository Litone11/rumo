import type { CSSProperties } from 'react'
import { Icon } from './Icon'
import { ProgressRing } from './ProgressRing'

/**
 * A list's badge: its emoji on a tile tinted with its colour. Without an emoji
 * a project shows its progress ring and an area its box icon, in the colour.
 */
export function ListIcon({
  kind,
  color,
  emoji,
  progress = 0,
  size = 'small',
}: {
  kind: 'area' | 'project'
  color: string
  emoji?: string
  progress?: number
  size?: 'small' | 'large'
}) {
  return (
    <span aria-hidden="true" className={`list-icon is-${size}`} style={{ '--list': color } as CSSProperties}>
      {emoji ? (
        <span className="list-emoji">{emoji}</span>
      ) : kind === 'project' ? (
        <ProgressRing color={color} size={size === 'large' ? 22 : 14} value={progress} />
      ) : (
        <Icon name="area" size={size === 'large' ? 24 : 15} strokeWidth={1.8} />
      )}
    </span>
  )
}
