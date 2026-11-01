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

const notchMask = (width: number) => {
  const path = `M0 ${NOTCH_HEIGHT}C34 ${NOTCH_HEIGHT} 30 ${NOTCH_RADIUS} ${NOTCH_CURVE} ${NOTCH_RADIUS}L${width - NOTCH_RADIUS} ${NOTCH_RADIUS}A${NOTCH_RADIUS} ${NOTCH_RADIUS} 0 0 0 ${width} 0L${width} ${NOTCH_HEIGHT}Z`
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${NOTCH_HEIGHT}' viewBox='0 0 ${width} ${NOTCH_HEIGHT}'><path d='${path}'/></svg>`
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
