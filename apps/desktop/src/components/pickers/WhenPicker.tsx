import { useState } from 'react'
import { addDays, formatRelative, fromKey, toKey, weekdayIndex } from '@rumo/core/dates'
import { parseWhen } from '@rumo/core/parseWhen'
import { describeRepeat, nextOccurrence } from '@rumo/core/repeat'
import { isDate, SOMEDAY } from '@rumo/core/tasks'
import type { Repeat } from '@rumo/core/types'
import { Icon } from '../Icon'
import { describeWhen, type WhenValue } from '@rumo/core/when'
import { MiniCalendar } from './MiniCalendar'
import { usePlacement } from './usePlacement'

export { describeWhen, type WhenValue }

const DURATIONS: [number, string][] = [
  [0, 'None'],
  [15, '15m'],
  [30, '30m'],
  [60, '1h'],
  [120, '2h'],
]

const UNITS: [Repeat['unit'], string][] = [
  ['day', 'Daily'],
  ['week', 'Weekly'],
  ['month', 'Monthly'],
  ['year', 'Yearly'],
]

const shortDay = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric' })

/**
 * The When popover: type a date, pick a shortcut or a day on the calendar,
 * and optionally a time, a duration and a repeat.
 */
export function WhenPicker({
  value,
  today,
  startOnRepeat = false,
  onChange,
  onClose,
}: {
  value: WhenValue
  /** opened for its repeat section */
  startOnRepeat?: boolean
  today: Date
  onChange: (value: WhenValue) => void
  onClose: () => void
}) {
  const placement = usePlacement<HTMLDivElement>()
  const [typed, setTyped] = useState('')
  const [showTime, setShowTime] = useState(Boolean(value.time))
  const [showRepeat, setShowRepeat] = useState(startOnRepeat || Boolean(value.repeat))
  const parsed = typed.trim() ? parseWhen(typed, today) : undefined
  const dated = isDate(value.when)
  const todayKey = toKey(today)

  // picking a day keeps the time and repeat already set; Someday clears them
  const pickDay = (when: string) => onChange(when === SOMEDAY ? { when } : { ...value, when })

  const applyTyped = () => {
    if (!parsed) return
    onChange({ ...value, ...parsed, duration: parsed.time ? value.duration : undefined })
    if (parsed.time) setShowTime(true)
    if (parsed.repeat) setShowRepeat(true)
    setTyped('')
    if (!parsed.time && !parsed.repeat) onClose()
  }

  const quick = [
    { key: todayKey, label: 'Today', icon: <Icon name="star" size={14} />, hint: shortDay.format(today), tone: 'today' },
    {
      key: toKey(addDays(today, 1)),
      label: 'Tomorrow',
      icon: <Icon name="sunrise" size={14} />,
      hint: shortDay.format(addDays(today, 1)),
      tone: 'tomorrow',
    },
    {
      key: toKey(addDays(today, 7 - weekdayIndex(today))),
      label: 'Next week',
      icon: <Icon name="next-week" size={14} />,
      hint: shortDay.format(addDays(today, 7 - weekdayIndex(today))),
      tone: 'week',
    },
    { key: SOMEDAY, label: 'Someday', icon: <Icon name="box" size={14} />, hint: '', tone: 'someday' },
  ]

  const repeat = value.repeat
  const setRepeat = (next?: Repeat) => onChange({ ...value, repeat: next })

  return (
    <div aria-label="When" className="popover when-picker" ref={placement} role="dialog">
      <label className="when-input">
        <Icon name="search" size={13} strokeWidth={2} />
        <input
          aria-label="Type a date"
          autoFocus
          onChange={(event) => setTyped(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              event.stopPropagation()
              applyTyped()
            }
          }}
          placeholder="tomorrow, fri 10am, 3 dec, every mon…"
          value={typed}
        />
      </label>

      {typed.trim() ? (
        parsed ? (
          <button className="when-option is-on" onClick={applyTyped} type="button">
            <Icon name="calendar" size={14} />
            <span>
              {describeWhen(parsed, today)}
              {parsed.repeat ? ` · ${describeRepeat(parsed.repeat).toLowerCase()}` : ''}
            </span>
            <kbd>↵</kbd>
          </button>
        ) : (
          <p className="when-hint">Try “tomorrow”, “fri 10am”, “in 2 weeks” or “every monday”.</p>
        )
      ) : (
        <>
          {quick.map((option) => (
            <button
              aria-pressed={value.when === option.key}
              className={`when-option tone-${option.tone}`}
              key={option.key}
              onClick={() => {
                pickDay(option.key)
                if (!showTime && !showRepeat) onClose()
              }}
              type="button"
            >
              {option.icon}
              <span>{option.label}</span>
              <small>{option.hint}</small>
            </button>
          ))}

          <MiniCalendar
            onPick={(key) => {
              pickDay(key)
              if (!showTime && !showRepeat) onClose()
            }}
            today={today}
            value={dated ? value.when : undefined}
          />
        </>
      )}

      {/* Time and duration */}
      {dated && showTime && (
        <div className="when-section">
          <div className="when-section-head">
            <span>
              <Icon name="clock" size={13} strokeWidth={2} /> Time
            </span>
            <input
              aria-label="Time"
              className="when-time"
              onChange={(event) => onChange({ ...value, time: event.target.value || undefined })}
              type="time"
              value={value.time ?? ''}
            />
          </div>
          {value.time && (
            <div aria-label="Duration" className="segmented" role="radiogroup">
              {DURATIONS.map(([minutes, label]) => (
                <button
                  aria-checked={(value.duration ?? 0) === minutes}
                  key={minutes}
                  onClick={() => onChange({ ...value, duration: minutes || undefined })}
                  role="radio"
                  type="button"
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Repeat */}
      {dated && showRepeat && (
        <div className="when-section">
          <div className="when-section-head">
            <span>
              <Icon name="repeat" size={13} strokeWidth={2} /> Repeat
            </span>
          </div>
          <div aria-label="Repeat" className="segmented" role="radiogroup">
            {UNITS.map(([unit, label]) => (
              <button
                aria-checked={repeat?.unit === unit}
                key={unit}
                onClick={() =>
                  setRepeat(repeat?.unit === unit ? undefined : { every: repeat?.every ?? 1, unit, from: repeat?.from ?? 'when' })
                }
                role="radio"
                type="button"
              >
                {label}
              </button>
            ))}
          </div>
          {repeat && (
            <>
              <div className="when-every">
                Every
                <span className="stepper">
                  <button
                    aria-label="Less often"
                    onClick={() => setRepeat({ ...repeat, every: Math.max(1, repeat.every - 1) })}
                    type="button"
                  >
                    −
                  </button>
                  <span>{repeat.every}</span>
                  <button
                    aria-label="More apart"
                    onClick={() => setRepeat({ ...repeat, every: Math.min(99, repeat.every + 1) })}
                    type="button"
                  >
                    +
                  </button>
                </span>
                {describeRepeat({ ...repeat, from: 'when' }).replace(/^Every( \d+)? /, '')}
              </div>
              <div aria-label="Count from" className="segmented is-two" role="radiogroup">
                <button aria-checked={repeat.from === 'when'} onClick={() => setRepeat({ ...repeat, from: 'when' })} role="radio" type="button">
                  On schedule
                </button>
                <button
                  aria-checked={repeat.from === 'completion'}
                  onClick={() => setRepeat({ ...repeat, from: 'completion' })}
                  role="radio"
                  type="button"
                >
                  After done
                </button>
              </div>
              <span className="when-hint">
                {repeat.from === 'when'
                  ? `Next one: ${formatRelative(nextOccurrence({ when: value.when }, repeat, fromKey(value.when!)), today)}`
                  : `${describeRepeat(repeat)}`}
              </span>
            </>
          )}
        </div>
      )}

      <div className="when-footer">
        {dated && !showTime && (
          <button onClick={() => setShowTime(true)} type="button">
            <Icon name="clock" size={13} strokeWidth={2} /> Time
          </button>
        )}
        {dated && !showRepeat && (
          <button onClick={() => setShowRepeat(true)} type="button">
            <Icon name="repeat" size={13} strokeWidth={2} /> Repeat
          </button>
        )}
        {value.when && (
          <button
            onClick={() => {
              onChange({})
              onClose()
            }}
            type="button"
          >
            Clear
          </button>
        )}
        {(showTime || showRepeat) && (
          <button className="is-primary" onClick={onClose} type="button">
            Done
          </button>
        )}
      </div>
    </div>
  )
}
