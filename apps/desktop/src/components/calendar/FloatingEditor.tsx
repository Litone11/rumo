import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

/** Where the editor grew from, in viewport coordinates (a clicked task, or the + button) */
export type Anchor = { top: number; left: number; width: number; height: number }

const GAP = 8
const MARGIN = 16

/**
 * Holds the task editor over the calendar, next to what opened it: below the
 * clicked task (or above when there's no room), and grows out of it like a
 * balloon filling up.
 */
export function FloatingEditor({ anchor, children }: { anchor?: Anchor; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' })

  useLayoutEffect(() => {
    const box = ref.current
    const parent = box?.offsetParent as HTMLElement | null
    if (!box || !parent) return
    // stay inside the hero; position relative to whatever the box is placed in
    const bounds = (document.querySelector('.content') ?? parent).getBoundingClientRect()
    const origin = parent.getBoundingClientRect()
    const width = box.offsetWidth
    const height = box.offsetHeight

    // without an anchor (the + button), sit in the middle of the hero and grow from its centre
    if (!anchor) {
      setStyle({
        top: bounds.top + (bounds.height - height) / 2 - origin.top,
        left: bounds.left + (bounds.width - width) / 2 - origin.left,
        transformOrigin: 'center',
      })
      return
    }
    const target = anchor

    const roomBelow = bounds.bottom - (target.top + target.height) - GAP - MARGIN
    const below = roomBelow >= height || roomBelow >= target.top - bounds.top - GAP - MARGIN
    const top = below ? target.top + target.height + GAP : target.top - GAP - height
    const left = Math.min(
      Math.max(target.left, bounds.left + MARGIN),
      bounds.right - MARGIN - width,
    )
    const clampedTop = Math.min(Math.max(top, bounds.top + MARGIN), bounds.bottom - MARGIN - height)

    // grow out of the anchor's centre
    const originX = target.left + target.width / 2 - left
    const originY = below ? 0 : height

    setStyle({
      top: clampedTop - origin.top,
      left: left - origin.left,
      transformOrigin: `${originX}px ${originY}px`,
    })
  }, [anchor])

  return (
    <div className="floating-editor" ref={ref} style={style}>
      {children}
    </div>
  )
}
