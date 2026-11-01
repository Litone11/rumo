import { useEffect, useRef, useState } from 'react'
import { useLists } from '@rumo/core/ListsContext'
import { INBOX_CALENDAR, INBOX_COLOR } from '@rumo/core/lists'
import { Icon } from '../Icon'

/** The calendars are the Inbox plus every project; each can be shown or hidden */
export function CalendarsMenu({
  hidden,
  onToggle,
}: {
  hidden: Set<string>
  onToggle: (calendar: string) => void
}) {
  const { projects } = useLists()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [open])

  const calendars = [
    { id: INBOX_CALENDAR, title: 'Inbox', color: INBOX_COLOR },
    ...projects.map((project) => ({ id: project.id, title: project.title, color: project.color })),
  ]

  return (
    <div className="calendars" ref={rootRef}>
      <button
        aria-expanded={open}
        aria-label="Calendars"
        className={`pill-button is-icon${hidden.size ? ' is-filtered' : ''}`}
        onClick={() => setOpen(!open)}
        title="Calendars"
      >
        <Icon name="calendars" size={16} strokeWidth={1.7} />
      </button>
      {open && (
        <div aria-label="Calendars" className="menu is-down calendars-menu" role="group">
          {calendars.map((calendar) => (
            <label className="calendar-toggle" key={calendar.id}>
              <input
                checked={!hidden.has(calendar.id)}
                onChange={() => onToggle(calendar.id)}
                type="checkbox"
              />
              <span aria-hidden="true" className="calendar-check" style={{ borderColor: calendar.color, background: hidden.has(calendar.id) ? 'transparent' : calendar.color }}>
                {!hidden.has(calendar.id) && <Icon name="check" size={10} strokeWidth={3.2} />}
              </span>
              <span className="nav-label">{calendar.title}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  )
}
