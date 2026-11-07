import { useEffect, useMemo, useState } from 'react'
import { MONTHS, WEEKDAYS } from '@rumo/core/dates'
import { groupByDate, groupDeadlinesByDate, notesByDate, onCalendars } from '@rumo/core/tasks'
import type { Note, Task } from '@rumo/core/types'
import { Icon } from '../Icon'
import { CalendarsMenu } from './CalendarsMenu'
import { MonthScroller, monthAnchorId } from './MonthScroller'
import { WEEK_TODAY_ID, WeekTimeline } from './WeekTimeline'

type Mode = 'month' | 'week'

// Which calendars are hidden is a per-device preference
const HIDDEN_KEY = 'rumo_hidden_calendars'

const loadHidden = () => {
  try {
    return new Set<string>(JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]'))
  } catch {
    return new Set<string>()
  }
}

export function CalendarView({
  tasks,
  notes,
  today,
  selected,
  onSelect,
  onOpen,
  onOpenNote,
  onMenu,
  onCreate,
}: {
  tasks: Task[]
  notes: Note[]
  today: Date
  selected: Date
  onSelect: (date: Date) => void
  /** a task clicked on the calendar opens in the floating editor */
  onOpen: (task: Task, anchor: DOMRect) => void
  onOpenNote: (note: Note) => void
  /** a task was right-clicked */
  onMenu: (task: Task, anchor: DOMRect) => void
  /** a double-click on a day (or a time, in the week) starts a task there */
  onCreate: (date: Date, anchor: DOMRect, time?: string) => void
}) {
  const [mode, setMode] = useState<Mode>('month')
  const [visibleMonth, setVisibleMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  )
  const [hidden, setHidden] = useState(loadHidden)
  const visible = useMemo(() => onCalendars(tasks, hidden), [tasks, hidden])
  const tasksByDate = useMemo(() => groupByDate(visible), [visible])
  const deadlinesByDate = useMemo(() => groupDeadlinesByDate(visible), [visible])
  const notesOnDay = useMemo(() => notesByDate(onCalendars(notes, hidden)), [notes, hidden])

  useEffect(() => {
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hidden]))
    } catch {
      // not saved; the choice lasts until the app closes
    }
  }, [hidden])

  const toggleCalendar = (calendar: string) =>
    setHidden((current) => {
      const next = new Set(current)
      if (next.has(calendar)) next.delete(calendar)
      else next.add(calendar)
      return next
    })

  // Scroll handlers fire constantly; only re-render when the month actually changes
  const syncMonth = (date: Date) =>
    setVisibleMonth((current) =>
      current.getFullYear() === date.getFullYear() && current.getMonth() === date.getMonth()
        ? current
        : new Date(date.getFullYear(), date.getMonth(), 1),
    )

  const moveMonth = (amount: number) => {
    const next = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + amount, 1)
    setVisibleMonth(next)
    document.getElementById(monthAnchorId(next))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const goToToday = () => {
    onSelect(today)
    setVisibleMonth(new Date(today.getFullYear(), today.getMonth(), 1))
    const target =
      mode === 'month'
        ? document.querySelector('.month-day[data-today]')
        : document.getElementById(WEEK_TODAY_ID)
    target?.scrollIntoView({
      behavior: 'smooth',
      block: mode === 'month' ? 'center' : 'nearest',
      inline: 'start',
    })
  }

  return (
    <main className={`content calendar-view is-${mode}`}>
      {/* the calendar fills the whole panel; the header floats over it */}
      {mode === 'month' ? (
        <MonthScroller
          selected={selected}
          onCreate={onCreate}
          notesByDate={notesOnDay}
          onMenu={onMenu}
          onOpen={onOpen}
          onOpenNote={onOpenNote}
          onSelect={onSelect}
          onVisibleMonth={syncMonth}
          deadlinesByDate={deadlinesByDate}
          tasksByDate={tasksByDate}
          today={today}
        />
      ) : (
        <WeekTimeline
          onCreate={onCreate}
          notesByDate={notesOnDay}
          onMenu={onMenu}
          onOpen={onOpen}
          onOpenNote={onOpenNote}
          onSelect={onSelect}
          onVisibleDate={syncMonth}
          deadlinesByDate={deadlinesByDate}
          tasksByDate={tasksByDate}
          today={today}
        />
      )}

      <header className="calendar-overlay">
        <h1 className="calendar-title">
          {MONTHS[visibleMonth.getMonth()]} <span>{visibleMonth.getFullYear()}</span>
        </h1>

        <nav aria-label="Calendar controls" className="calendar-nav">
          {mode === 'month' && (
            <>
              <button aria-label="Previous month" className="pill-button is-icon" onClick={() => moveMonth(-1)}>
                <Icon name="chevron-left" size={16} strokeWidth={1.8} />
              </button>
              <button aria-label="Next month" className="pill-button is-icon" onClick={() => moveMonth(1)}>
                <Icon name="chevron-right" size={16} strokeWidth={1.8} />
              </button>
            </>
          )}
          <button className="pill-button" onClick={goToToday}>
            Today
          </button>
          <CalendarsMenu hidden={hidden} onToggle={toggleCalendar} />
          <span aria-hidden="true" className="calendar-nav-divider" />
          <div aria-label="Calendar view" className="calendar-modes" role="group">
            {(['month', 'week'] as const).map((value) => (
              <button
                aria-pressed={mode === value}
                className="pill-button"
                key={value}
                onClick={() => setMode(value)}
              >
                {value === 'month' ? 'Month' : 'Week'}
              </button>
            ))}
          </div>
        </nav>
      </header>

      {mode === 'month' && (
        <div aria-hidden="true" className="month-weekdays">
          {WEEKDAYS.map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>
      )}
    </main>
  )
}
