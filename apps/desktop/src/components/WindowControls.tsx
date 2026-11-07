import type { CSSProperties } from 'react'
import { notchMask } from './Toolbar'

// The traffic lights sit top-left on every system: macOS draws its own (x 18–70,
// see trafficLightPosition in electron/main.ts) and WindowControls draws the same
// on Windows. The sidebar and search buttons go beside them (to x 146). With the
// sidebar hidden they'd sit on the hero, so the toolbar's notch, mirrored, holds
// them, its curve starting just past the last button.
const NOTCH_HEIGHT = 46
const NOTCH_CURVE = 44
const NOTCH_WIDTH = NOTCH_CURVE + 134

/** The CSS variables that cut the traffic lights' notch into the hero's top-left (sidebar hidden) */
export const leftNotchStyle = (sidebarHidden: boolean) =>
  (sidebarHidden
    ? {
        '--left-notch': notchMask(NOTCH_WIDTH, NOTCH_HEIGHT, NOTCH_CURVE, 'both'),
        '--left-notch-width': `${NOTCH_WIDTH}px`,
        '--left-notch-height': `${NOTCH_HEIGHT}px`,
        '--hero-radius-top-left': '0',
      }
    : {}) as CSSProperties

/** The CSS variables for a notch at the top-right holding a page's own actions (a list's notes, an open note's) */
export const actionsNotchStyle = (buttons: number) => {
  const width = NOTCH_CURVE + buttons * 36 + (buttons - 1) * 2 + 12
  return {
    '--top-notch': notchMask(width, NOTCH_HEIGHT, NOTCH_CURVE, 'vertical'),
    '--top-notch-width': `${width}px`,
    '--top-notch-height': `${NOTCH_HEIGHT}px`,
    '--hero-radius-top-right': '0',
  } as CSSProperties
}

/** Close, minimise and maximise as macOS-style traffic lights, for Windows, where
 *  the window has no native buttons; macOS keeps its own, so this renders nothing there */
export function WindowControls() {
  const api = window.electronAPI
  if (!api || api.platform === 'darwin') return null

  return (
    <div className="traffic-lights">
      <button aria-label="Fechar" className="is-close" onClick={api.close} type="button">
        <svg aria-hidden="true" viewBox="0 0 12 12">
          <path d="M3.5 3.5l5 5M8.5 3.5l-5 5" />
        </svg>
      </button>
      <button aria-label="Minimizar" className="is-minimize" onClick={api.minimize} type="button">
        <svg aria-hidden="true" viewBox="0 0 12 12">
          <path d="M3 6h6" />
        </svg>
      </button>
      <button aria-label="Maximizar" className="is-maximize" onClick={api.toggleMaximize} type="button">
        <svg aria-hidden="true" viewBox="0 0 12 12">
          <path d="M3.5 3.5h3.5l-3.5 3.5zM8.5 8.5H5l3.5-3.5z" />
        </svg>
      </button>
    </div>
  )
}
