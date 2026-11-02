import { type CSSProperties, useEffect, useState } from 'react'
import { Icon } from './Icon'
import { notchMask } from './Toolbar'

const isWindowsFrame = () => !!window.electronAPI && window.electronAPI.platform !== 'darwin'

// The cut-out at the hero's top-right corner that holds the buttons: the
// toolbar's notch mirrored, shallower to fit the shorter buttons
const NOTCH_HEIGHT = 46
const NOTCH_CURVE = 52
const NOTCH_WIDTH = NOTCH_CURVE + 3 * 36 + 2 * 2 + 8

/** The CSS variables that cut the window buttons' notch into the hero (none on macOS) */
export const windowNotchStyle = () =>
  (isWindowsFrame()
    ? {
        '--window-notch': notchMask(NOTCH_WIDTH, NOTCH_HEIGHT, NOTCH_CURVE, true),
        '--window-notch-width': `${NOTCH_WIDTH}px`,
        '--window-notch-height': `${NOTCH_HEIGHT}px`,
        '--hero-radius-top-right': '0',
      }
    : {}) as CSSProperties

/** Minimise, maximise and close for Windows, where the window has no native
 *  buttons; macOS keeps its traffic lights, so this renders nothing there */
export function WindowControls() {
  const api = window.electronAPI
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    if (!api || !isWindowsFrame()) return
    api.isMaximized().then(setMaximized)
    return api.onMaximizedChange(setMaximized)
  }, [api])

  if (!api || !isWindowsFrame()) return null

  return (
    <div className="window-controls">
      <button aria-label="Minimizar" onClick={api.minimize} type="button">
        <Icon name="window-minimize" size={16} strokeWidth={1.6} />
      </button>
      <button aria-label={maximized ? 'Restaurar' : 'Maximizar'} onClick={api.toggleMaximize} type="button">
        <Icon name={maximized ? 'window-restore' : 'window-maximize'} size={16} strokeWidth={1.6} />
      </button>
      <button aria-label="Fechar" className="is-close" onClick={api.close} type="button">
        <Icon name="close" size={16} strokeWidth={1.6} />
      </button>
    </div>
  )
}
