import { useLayoutEffect, useRef } from 'react'

// room kept clear at the bottom for the toolbar in the hero's corner
const TOOLBAR_CLEARANCE = 72
const GAP = 16

/**
 * Keeps a popover inside the hero: it opens below its anchor, or above when
 * there's more room there, and scrolls if it's taller than the room it has.
 * Runs after every render, since sections inside a popover can grow.
 */
export function usePlacement<T extends HTMLElement>() {
  const ref = useRef<T>(null)

  useLayoutEffect(() => {
    const popover = ref.current
    const anchor = popover?.parentElement
    if (!popover || !anchor) return
    const bounds = (popover.closest('.content') ?? document.body).getBoundingClientRect()
    const box = anchor.getBoundingClientRect()
    const below = bounds.bottom - TOOLBAR_CLEARANCE - box.bottom - GAP
    const above = box.top - bounds.top - GAP
    const up = popover.scrollHeight > below && above > below
    popover.classList.toggle('is-up', up)
    popover.style.maxHeight = `${Math.max(180, up ? above : below)}px`
  })

  return ref
}
