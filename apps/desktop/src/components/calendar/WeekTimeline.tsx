import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useLists } from '@rumo/core/ListsContext'
import { addDays, isSameDay, MONTHS, toKey, WEEKDAYS, weekdayIndex } from '@rumo/core/dates'
import type { Note, Task } from '@rumo/core/types'
import { Icon } from '../Icon'
import { NoteEvent } from './NoteEvent'

const HOUR_HEIGHT = 56
const DAYS_BEFORE = 7
const DAYS_TOTAL = 28
const MAX_ANYTIME = 2
/** hours shown above "now" when the view opens */
const LEAD_HOURS = 2

export const WEEK_TODAY_ID = 'week-today'

const minutesOf = (time: string) => {
  const [hour, minute] = time.split(':').map(Number)
  return hour * 60 + minute
}

const timeTop = (minutes: number) => (minutes / 60) * HOUR_HEIGHT

export function WeekTimeline({
  today,
  tasksByDate,
  deadlinesByDate,
  notesByDate,
  onSelect,
  onCreate,
  onOpen,
  onOpenNote,
  onMenu,
  onVisibleDate,
}: {
  today: Date
  tasksByDate: Map<string, Task[]>
  /** tasks due that day, shown with a flag */
  deadlinesByDate: Map<string, Task[]>
  notesByDate: Map<string, Note[]>
  onSelect: (date: Date) => void
  /** double-clicking a spot starts a task on that day, at that time */
  onCreate: (date: Date, anchor: DOMRect, time?: string) => void
  /** opens the task; the rect is where it was clicked, so the editor grows from there */
  onOpen: (task: Task, anchor: DOMRect) => void
  onOpenNote: (note: Note) => void
  onMenu: (task: Task, anchor: DOMRect) => void
  onVisibleDate: (date: Date) => void
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const { colorOf } = useLists()
  const headsRef = useRef<HTMLDivElement>(null)
  const timesRef = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(() => new Date())
  const dates = useMemo(
    () => Array.from({ length: DAYS_TOTAL }, (_, index) => addDays(today, index - DAYS_BEFORE)),
    [today],
  )
  const hours = Array.from({ length: 23 }, (_, index) => index + 1)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  // Open on today, a little before the current hour
  useEffect(() => {
    const container = scrollRef.current
    const current = document.getElementById(WEEK_TODAY_ID)
    if (!container || !current) return
    container.scrollLeft = current.offsetLeft - gutterWidth(container)
    container.scrollTop = timeTop(Math.max(0, nowMinutes - LEAD_HOURS * 60))
    syncOverlays()
  }, [])

  const gutterWidth = (container: HTMLElement) =>
    container.querySelector<HTMLElement>('.week-gutter')?.offsetWidth ?? 0

  // Day headings and hour labels live outside the scroller (nothing solid has
  // to hide the grid behind them); they follow its scroll directly, without a re-render
  const syncOverlays = () => {
    const container = scrollRef.current
    if (!container) return
    if (headsRef.current) headsRef.current.style.transform = `translateX(${-container.scrollLeft}px)`
    if (timesRef.current) timesRef.current.style.transform = `translateY(${-container.scrollTop}px)`
  }

  // The hours start right under the day headings, which grow when a day has untimed tasks
  const [top, setTop] = useState<number>()
  useLayoutEffect(() => {
    const heads = headsRef.current?.parentElement
    if (!heads) return
    const next = heads.offsetTop + heads.offsetHeight + 12
    if (next !== top) setTop(next)
  })
  const topStyle = top ? ({ '--week-top': `${top}px` } as CSSProperties) : undefined

  const handleScroll = () => {
    syncOverlays()
    const container = scrollRef.current
    if (!container) return
    const focusLine = container.scrollLeft + gutterWidth(container) + 100
    let visible = 0
    container.querySelectorAll<HTMLElement>('.timeline-day').forEach((column, index) => {
      if (column.offsetLeft <= focusLine) visible = index
    })
    onVisibleDate(dates[visible])
  }

  return (
    <>
      <div className="week-scroller" onScroll={handleScroll} ref={scrollRef} style={topStyle}>
        <div className="week-grid" style={{ '--days': DAYS_TOTAL } as CSSProperties}>
          <div aria-hidden="true" className="week-gutter" />

          {dates.map((date) => {
            const key = toKey(date)
            const isToday = isSameDay(date, today)
            const timed = (tasksByDate.get(key) ?? []).filter((task) => task.time)

            return (
              <div
                className="timeline-day"
                id={isToday ? WEEK_TODAY_ID : undefined}
                key={key}
                onClick={() => onSelect(date)}
                onDoubleClick={(event) => {
                  if ((event.target as HTMLElement).closest('.timeline-event')) return
                  const column = event.currentTarget.getBoundingClientRect()
                  // the spot clicked, rounded to the quarter hour
                  const minutes = Math.round(((event.clientY - column.top) / HOUR_HEIGHT) * 4) * 15
                  const clamped = Math.min(Math.max(minutes, 0), 23 * 60 + 45)
                  const time = `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`
                  onCreate(date, new DOMRect(event.clientX - 20, event.clientY - 10, 40, 20), time)
                }}
              >
                {timed.map((task) => (
                  <button
                    className="timeline-event"
                    key={task.id}
                    onContextMenu={(event) => {
                      event.preventDefault()
                      event.stopPropagation()
                      onMenu(task, event.currentTarget.getBoundingClientRect())
                    }}
                    onClick={(event) => {
                      event.stopPropagation()
                      onOpen(task, event.currentTarget.getBoundingClientRect())
                    }}
                    style={
                      {
                        '--area': colorOf(task),
                        top: timeTop(minutesOf(task.time!)),
                        // a task with a duration fills its slot; others get the standard block
                        ...(task.duration ? { height: Math.max(26, timeTop(task.duration) - 4) } : {}),
                      } as CSSProperties
                    }
                  >
                    <strong>
                      <i aria-hidden="true" />
                      <span>{task.title}</span>
                    </strong>
                    <time>{task.time}</time>
                  </button>
                ))}
                {isToday && <div aria-hidden="true" className="timeline-now" style={{ top: timeTop(nowMinutes) }} />}
              </div>
            )
          })}
        </div>
      </div>

      <div aria-hidden="true" className="week-times" style={topStyle}>
        <div className="week-times-track" ref={timesRef}>
          {hours.map((hour) => (
            <span key={hour} style={{ top: timeTop(hour * 60) }}>
              {String(hour).padStart(2, '0')}:00
            </span>
          ))}
        </div>
      </div>

      <div className="week-heads">
        <div className="week-heads-track" ref={headsRef}>
          {dates.map((date) => {
            const key = toKey(date)
            // the day's deadlines come first, then its tasks without a time
            const untimed = [
              ...(deadlinesByDate.get(key) ?? []).map((task) => ({ task, due: true })),
              ...(tasksByDate.get(key) ?? []).filter((task) => !task.time).map((task) => ({ task, due: false })),
            ]
            const notes = notesByDate.get(key) ?? []
            const hidden = untimed.length + notes.length - MAX_ANYTIME

            return (
              <div className="week-head" key={key}>
                <button
                  className={`week-head-day${isSameDay(date, today) ? ' is-today' : ''}`}
                  onClick={() => onSelect(date)}
                >
                  <span>{WEEKDAYS[weekdayIndex(date)]}</span>
                  <strong>{date.getDate()}</strong>
                  {date.getDate() === 1 && <small>{MONTHS[date.getMonth()].slice(0, 3)}</small>}
                </button>
                {untimed.slice(0, MAX_ANYTIME).map(({ task, due }) => (
                  <button
                    className={`day-event${due ? ' is-deadline' : ''}`}
                    key={`${task.id}${due ? '-due' : ''}`}
                    onClick={(event) => onOpen(task, event.currentTarget.getBoundingClientRect())}
                    style={{ '--area': colorOf(task) } as CSSProperties}
                    title={due ? `Due: ${task.title}` : task.title}
                  >
                    {due ? <Icon name="flag" size={11} strokeWidth={2.2} /> : <i aria-hidden="true" />}
                    <span>{task.title}</span>
                  </button>
                ))}
                {notes.slice(0, Math.max(0, MAX_ANYTIME - untimed.length)).map((note) => (
                  <NoteEvent key={note.id} note={note} onOpen={onOpenNote} />
                ))}
                {hidden > 0 && <span className="day-more">+{hidden}</span>}
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}
