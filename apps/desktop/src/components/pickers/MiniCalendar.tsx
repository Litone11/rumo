import { useState } from 'react'
import { addDays, fromKey, MONTHS, toKey, weekdayIndex } from '@rumo/core/dates'
import { Icon } from '../Icon'

/** A month grid to pick a day from; today in yellow, the picked day in white */
export function MiniCalendar({
  value,
  today,
  onPick,
}: {
  /** yyyy-mm-dd, the picked day */
  value?: string
  today: Date
  onPick: (key: string) => void
}) {
  const start = value ? fromKey(value) : today
  const [month, setMonth] = useState(() => new Date(start.getFullYear(), start.getMonth(), 1))
  const todayKey = toKey(today)

  const first = addDays(month, -weekdayIndex(month))
  const days = Array.from({ length: 42 }, (_, index) => addDays(first, index))
  // drop a sixth row that is entirely next month
  const visible = days[35].getMonth() !== month.getMonth() ? days.slice(0, 35) : days

  const move = (amount: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + amount, 1))

  return (
    <div className="mini-calendar">
      <div className="mini-calendar-head">
        <span>
          {MONTHS[month.getMonth()]} {month.getFullYear()}
        </span>
        <div>
          <button aria-label="Previous month" onClick={() => move(-1)} type="button">
            <Icon name="chevron-left" size={13} strokeWidth={2.2} />
          </button>
          <button aria-label="Next month" onClick={() => move(1)} type="button">
            <Icon name="chevron-right" size={13} strokeWidth={2.2} />
          </button>
        </div>
      </div>
      <div aria-hidden="true" className="mini-calendar-weekdays">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => (
          <span key={index}>{day}</span>
        ))}
      </div>
      <div className="mini-calendar-grid" role="grid">
        {visible.map((date) => {
          const key = toKey(date)
          const classes = [
            key === value ? 'is-picked' : '',
            key === todayKey ? 'is-today' : '',
            key < todayKey ? 'is-past' : '',
            date.getMonth() !== month.getMonth() ? 'is-outside' : '',
          ].join(' ')
          return (
            <button
              aria-label={date.toDateString()}
              aria-pressed={key === value}
              className={classes}
              key={key}
              onClick={() => onPick(key)}
              type="button"
            >
              {date.getDate()}
            </button>
          )
        })}
      </div>
    </div>
  )
}
