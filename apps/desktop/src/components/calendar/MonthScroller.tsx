import { useEffect, useMemo, useRef, type CSSProperties } from 'react'
import { useLists } from '@rumo/core/ListsContext'
import { addDays, MONTHS, toKey, weekdayIndex } from '@rumo/core/dates'
import type { Note, Task } from '@rumo/core/types'
import { Icon } from '../Icon'
import { NoteEvent } from './NoteEvent'

const MAX_EVENTS = 3
const MONTHS_BEFORE = 6
const MONTHS_AFTER = 18

export const monthAnchorId = (date: Date) => `month-${date.getFullYear()}-${date.getMonth()}`

export function MonthScroller({
  today,
  tasksByDate,
  deadlinesByDate,
  notesByDate,
  selected,
  onSelect,
  onCreate,
  onOpen,
  onOpenNote,
  onMenu,
  onVisibleMonth,
}: {
  today: Date
  tasksByDate: Map<string, Task[]>
  /** tasks due that day, shown with a flag */
  deadlinesByDate: Map<string, Task[]>
  notesByDate: Map<string, Note[]>
  /** the day new tasks go to; its number gets a ring */
  selected: Date
  onSelect: (date: Date) => void
  /** double-clicking a day starts a task on it */
  onCreate: (date: Date, anchor: DOMRect) => void
  /** opens the task; the rect is where it was clicked, so the editor grows from there */
  onOpen: (task: Task, anchor: DOMRect) => void
  onOpenNote: (note: Note) => void
  onMenu: (task: Task, anchor: DOMRect) => void
  onVisibleMonth: (month: Date) => void
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const { colorOf } = useLists()
  const todayKey = toKey(today)
  const selectedKey = toKey(selected)

  // Continuous weeks, Monday first, spanning the whole range
  const weeks = useMemo(() => {
    const first = new Date(today.getFullYear(), today.getMonth() - MONTHS_BEFORE, 1)
    const last = new Date(today.getFullYear(), today.getMonth() + MONTHS_AFTER, 0)
    const start = addDays(first, -weekdayIndex(first))
    const end = addDays(last, 6 - weekdayIndex(last))
    const count = Math.round((end.getTime() - start.getTime()) / 86_400_000 / 7) + 1
    return Array.from({ length: count }, (_, week) =>
      Array.from({ length: 7 }, (_, day) => addDays(start, week * 7 + day)),
    )
  }, [today])

  useEffect(() => {
    const container = scrollRef.current
    const target = container?.querySelector<HTMLElement>('[data-today="true"]')
    if (container && target) {
      container.scrollTop = Math.max(0, target.offsetTop - container.clientHeight / 3)
    }
  }, [])

  const handleScroll = () => {
    const container = scrollRef.current
    if (!container) return
    const focusLine = container.scrollTop + container.clientHeight / 3
    for (const week of container.querySelectorAll<HTMLElement>('.month-week')) {
      if (week.offsetTop + week.offsetHeight >= focusLine) {
        // the last day of the week decides which month it belongs to
        const key = week.lastElementChild?.getAttribute('data-date')
        if (key) {
          const [year, month] = key.split('-').map(Number)
          onVisibleMonth(new Date(year, month - 1, 1))
        }
        break
      }
    }
  }

  return (
    <div className="month-scroller" onScroll={handleScroll} ref={scrollRef}>
      {weeks.map((week) => (
        <div className="month-week" key={toKey(week[0])}>
          {week.map((date) => {
            const key = toKey(date)
            const isFirst = date.getDate() === 1
            const due = (deadlinesByDate.get(key) ?? []).map((task) => ({ task, due: true }))
            const items = [...due, ...(tasksByDate.get(key) ?? []).map((task) => ({ task, due: false }))]
            const notes = notesByDate.get(key) ?? []
            const hidden = items.length + notes.length - MAX_EVENTS

            return (
              <div
                className={`month-day${key < todayKey ? ' is-past' : ''}`}
                data-date={key}
                data-today={key === todayKey || undefined}
                id={isFirst ? monthAnchorId(date) : undefined}
                key={key}
                // clicking anywhere in the day picks it; a double-click starts a task there
                onClick={() => onSelect(date)}
                onDoubleClick={(event) => {
                  if ((event.target as HTMLElement).closest('.day-event')) return
                  onCreate(date, event.currentTarget.getBoundingClientRect())
                }}
              >
                <button
                  aria-label={date.toDateString()}
                  aria-pressed={key === selectedKey}
                  className={`day-number${key === todayKey ? ' is-today' : ''}${isFirst ? ' is-first' : ''}${key === selectedKey ? ' is-selected' : ''}`}
                >
                  {isFirst ? `${MONTHS[date.getMonth()].slice(0, 3)} 1` : date.getDate()}
                </button>
                <div className="day-events">
                  {items.slice(0, MAX_EVENTS).map(({ task, due }) => (
                    <button
                      className={`day-event${due ? ' is-deadline' : ''}`}
                      key={`${task.id}${due ? '-due' : ''}`}
                      onContextMenu={(event) => {
                        event.preventDefault()
                        event.stopPropagation()
                        onMenu(task, event.currentTarget.getBoundingClientRect())
                      }}
                      onClick={(event) => {
                        event.stopPropagation()
                        onOpen(task, event.currentTarget.getBoundingClientRect())
                      }}
                      style={{ '--area': colorOf(task) } as CSSProperties}
                      title={due ? `Due: ${task.title}` : task.time ? `${task.time} · ${task.title}` : task.title}
                    >
                      {due ? <Icon name="flag" size={11} strokeWidth={2.2} /> : <i aria-hidden="true" />}
                      <span>{task.title}</span>
                    </button>
                  ))}
                  {notes.slice(0, Math.max(0, MAX_EVENTS - items.length)).map((note) => (
                    <NoteEvent key={note.id} note={note} onOpen={onOpenNote} />
                  ))}
                  {hidden > 0 && <span className="day-more">+{hidden}</span>}
                </div>
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
