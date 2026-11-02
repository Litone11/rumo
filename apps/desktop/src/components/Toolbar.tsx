import type { CSSProperties, MouseEvent } from 'react'
import { Icon, type IconName } from './Icon'

export type ToolbarAction = {
  label: string
  icon: IconName
  onClick: (event: MouseEvent<HTMLButtonElement>) => void
  pressed?: boolean
  shortcut?: string
}

// The notch's geometry: an S-curve rising from the hero's bottom edge, then a
// rounded corner where it meets the hero's right edge (see .content's mask)
const NOTCH_HEIGHT = 64
const NOTCH_CURVE = 64
const NOTCH_RADIUS = 14
const BUTTON_WIDTH = 46
const PADDING = 12

/** The notch's shape as a mask image. `flipped` mirrors it: 'vertical' for a
 *  cut-out at the hero's top-right corner, 'both' for its top-left (WindowControls.tsx) */
export const notchMask = (
  width: number,
  height = NOTCH_HEIGHT,
  curve = NOTCH_CURVE,
  flipped: false | 'vertical' | 'both' = false,
) => {
  const path = `M0 ${height}C${curve * 0.53} ${height} ${curve * 0.47} ${NOTCH_RADIUS} ${curve} ${NOTCH_RADIUS}L${width - NOTCH_RADIUS} ${NOTCH_RADIUS}A${NOTCH_RADIUS} ${NOTCH_RADIUS} 0 0 0 ${width} 0L${width} ${height}Z`
  const matrix = { vertical: `1 0 0 -1 0 ${height}`, both: `-1 0 0 -1 ${width} ${height}` }
  const transform = flipped ? ` transform='matrix(${matrix[flipped]})'` : ''
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}' viewBox='0 0 ${width} ${height}'><path d='${path}'${transform}/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

/** The CSS variables that size the hero's cut-out to fit this many buttons */
export const notchStyle = (buttons: number) => {
  const width = NOTCH_CURVE + buttons * BUTTON_WIDTH + PADDING
  return {
    '--notch': notchMask(width),
    '--notch-width': `${width}px`,
    '--notch-height': `${NOTCH_HEIGHT}px`,
    '--notch-curve': `${NOTCH_CURVE}px`,
  } as CSSProperties
}

/** Things-style actions in the cut-out at the hero's bottom-right corner */
export function Toolbar({ actions }: { actions: ToolbarAction[] }) {
  return (
    <div aria-label="Actions" className="toolbar" role="toolbar">
      {actions.map((action) => (
        <button
          aria-label={action.label}
          aria-pressed={action.pressed}
          key={action.label}
          onClick={action.onClick}
          title={action.shortcut ? `${action.label} (${action.shortcut})` : action.label}
        >
          <Icon name={action.icon} size={18} strokeWidth={1.8} />
        </button>
      ))}
    </div>
  )
}
