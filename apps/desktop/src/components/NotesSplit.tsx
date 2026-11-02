import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { notePreview, parseInline } from '@rumo/core/notes'
import type { Note } from '@rumo/core/types'
import { Icon } from './Icon'

// Wide enough for the notes beside the tasks; narrower, they sit below them
const WIDE_FROM = 820
const DEFAULT_WIDTH = 340
const DEFAULT_HEIGHT = 260
const MIN_HEIGHT = 150
// the tasks always keep at least this much room
const MIN_TASKS = 360
const MIN_TASKS_HEIGHT = 200

const WIDTH_KEY = 'rumo_notes_width'
const HEIGHT_KEY = 'rumo_notes_height'

const loadSize = (key: string, fallback: number) => {
  try {
    return Number(localStorage.getItem(key)) || fallback
  } catch {
    return fallback
  }
}

const saveSize = (key: string, value: number) => {
  try {
    localStorage.setItem(key, String(Math.round(value)))
  } catch {
    // not remembered; the default comes back next time
  }
}

const dayName = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

const edited = (iso: string | undefined) => {
  if (!iso) return ''
  const date = new Date(iso)
  const today = new Date()
  if (date.toDateString() === today.toDateString()) return 'Today'
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return dayName.format(date)
}

/** The body's first line as plain text, under the title */
const preview = (note: Note) => {
  const line = notePreview(note.body)
  return parseInline(line === note.title.trim() ? '' : line)
    .map((part) => part.text)
    .join('')
}

/**
 * A list's tasks (the children, its hero) with its notes beside them, or below
 * them when the window is narrow. The handle between the two drags to resize
 * them; the size is remembered on this device. The toolbar sits in a notch cut
 * into whichever surface reaches its corner.
 */
export function NotesSplit({
  children,
  notes,
  onOpen,
  onHide,
}: {
  children: ReactNode
  notes: Note[]
  onOpen: (note: Note) => void
  /** minimises the panel; the toolbar's notes button brings it back */
  onHide: () => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [wide, setWide] = useState(true)
  const [width, setWidth] = useState(() => loadSize(WIDTH_KEY, DEFAULT_WIDTH))
  const [height, setHeight] = useState(() => loadSize(HEIGHT_KEY, DEFAULT_HEIGHT))
  const [query, setQuery] = useState('')

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const observer = new ResizeObserver(([entry]) => setWide(entry.contentRect.width >= WIDE_FROM))
    observer.observe(root)
    return () => observer.disconnect()
  }, [])

  // The panel never gets narrower than the toolbar's notch it holds, nor squeezes the tasks out
  const limits = () => {
    const root = rootRef.current!
    const rect = root.getBoundingClientRect()
    const notch = parseFloat(getComputedStyle(root).getPropertyValue('--notch-width')) || 300
    return {
      rect,
      minWidth: notch + 16,
      maxWidth: Math.max(notch + 16, rect.width - MIN_TASKS),
      maxHeight: Math.max(MIN_HEIGHT, rect.height - MIN_TASKS_HEIGHT),
    }
  }

  const clampWidth = (value: number) => {
    if (!rootRef.current) return value
    const { minWidth, maxWidth } = limits()
    return Math.min(maxWidth, Math.max(minWidth, value))
  }

  const clampHeight = (value: number) => {
    if (!rootRef.current) return value
    return Math.min(limits().maxHeight, Math.max(MIN_HEIGHT, value))
  }

  const onHandleDown = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onHandleMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const { rect } = limits()
    if (wide) setWidth(clampWidth(rect.right - event.clientX - 5))
    else setHeight(clampHeight(rect.bottom - event.clientY - 5))
  }

  const onHandleUp = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.releasePointerCapture(event.pointerId)
    if (wide) saveSize(WIDTH_KEY, width)
    else saveSize(HEIGHT_KEY, height)
  }

  // double-clicking the handle puts the default size back
  const resetSize = () => {
    if (wide) {
      setWidth(clampWidth(DEFAULT_WIDTH))
      saveSize(WIDTH_KEY, DEFAULT_WIDTH)
    } else {
      setHeight(clampHeight(DEFAULT_HEIGHT))
      saveSize(HEIGHT_KEY, DEFAULT_HEIGHT)
    }
  }

  const q = query.trim().toLowerCase()
  const shown = q ? notes.filter((note) => `${note.title}\n${note.body}`.toLowerCase().includes(q)) : notes

  return (
    <div
      className={`notes-split ${wide ? 'is-wide' : 'is-narrow'}`}
      ref={rootRef}
      style={{ '--notes-width': `${clampWidth(width)}px`, '--notes-height': `${clampHeight(height)}px` } as CSSProperties}
    >
      {children}

      <div
        aria-label={wide ? 'Resize notes width' : 'Resize notes height'}
        aria-orientation={wide ? 'vertical' : 'horizontal'}
        className="notes-handle"
        onDoubleClick={resetSize}
        onPointerDown={onHandleDown}
        onPointerMove={onHandleMove}
        onPointerUp={onHandleUp}
        role="separator"
        title="Drag to resize · double-click to reset"
      />

      <section aria-label="Notes" className="notes-panel">
        <header className="notes-header">
          <div className="notes-title">
            <h2>
              Notes {notes.length > 0 && <span>{notes.length}</span>}
            </h2>
            <button aria-label="Hide notes" className="icon-button" onClick={onHide} title="Hide notes">
              <Icon name={wide ? 'chevron-right' : 'chevron-down'} size={16} strokeWidth={2} />
            </button>
          </div>
          {notes.length > 0 && (
            <label className="notes-search">
              <Icon name="search" size={14} strokeWidth={2} />
              <input
                aria-label="Search notes"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search notes"
                value={query}
              />
            </label>
          )}
        </header>

        {shown.length > 0 ? (
          <div className="notes-items">
            {shown.map((note) => (
              <button className="note-item" key={note.id} onClick={() => onOpen(note)}>
                <strong>{note.title.trim() || 'Untitled'}</strong>
                {preview(note) && <span>{preview(note)}</span>}
                <small>{edited(note.updatedAt)}</small>
              </button>
            ))}
          </div>
        ) : (
          <p className="notes-empty">{q ? 'No matches.' : 'No notes yet. The note + below starts one.'}</p>
        )}
      </section>
    </div>
  )
}
