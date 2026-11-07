import { useState } from 'react'
import { addDays, fromKey, toKey, weekdayIndex } from '@rumo/core/dates'
import { parseWhen } from '@rumo/core/parseWhen'
import { isDate } from '@rumo/core/tasks'
import { Icon } from '../Icon'
import { MiniCalendar } from './MiniCalendar'
import { usePlacement } from './usePlacement'

/** The popover for picking a single day: a task's deadline, by default, or a note's date */
export function DeadlinePicker({
  value,
  today,
  label = 'Deadline',
  icon = 'flag',
  verb = 'Due',
  removeLabel = 'Remove deadline',
  onChange,
  onClose,
}: {
  value?: string
  today: Date
  label?: string
  icon?: 'flag' | 'calendar'
  /** before the day typed, as in "Due Fri 6 Nov" */
  verb?: string
  removeLabel?: string
  onChange: (deadline?: string) => void
  onClose: () => void
}) {
  const placement = usePlacement<HTMLDivElement>()
  const [typed, setTyped] = useState('')
  const parsed = typed.trim() ? parseWhen(typed, today) : undefined
  const typedDay = parsed && isDate(parsed.when) ? parsed.when : undefined

  const pick = (key?: string) => {
    onChange(key)
    onClose()
  }

  const endOfWeek = addDays(today, 6 - weekdayIndex(today))

  return (
    <div aria-label={label} className="popover deadline-picker" ref={placement} role="dialog">
      <label className="when-input">
        <Icon name={icon} size={13} strokeWidth={2} />
        <input
          aria-label={`Type a ${label.toLowerCase()}`}
          autoFocus
          onChange={(event) => setTyped(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              event.stopPropagation()
              if (typedDay) pick(typedDay)
            }
          }}
          placeholder="fri, in 2 weeks, 15 nov…"
          value={typed}
        />
      </label>
      {typed.trim() && !typedDay && <p className="when-hint">Try “fri”, “in 2 weeks” or “15 nov”.</p>}
      {typedDay && (
        <button className="when-option is-on" onClick={() => pick(typedDay)} type="button">
          <Icon name={icon} size={14} />
          <span>{verb} {new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(fromKey(typedDay))}</span>
          <kbd>↵</kbd>
        </button>
      )}
      {!typed.trim() && (
        <>
          <div className="deadline-quick">
            <button onClick={() => pick(toKey(today))} type="button">
              Today
            </button>
            <button onClick={() => pick(toKey(endOfWeek))} type="button">
              End of week
            </button>
            <button onClick={() => pick(toKey(addDays(today, 7)))} type="button">
              In a week
            </button>
          </div>
          <MiniCalendar onPick={pick} today={today} value={value} />
        </>
      )}
      {value && (
        <div className="when-footer">
          <button onClick={() => pick(undefined)} type="button">
            {removeLabel}
          </button>
        </div>
      )}
    </div>
  )
}
