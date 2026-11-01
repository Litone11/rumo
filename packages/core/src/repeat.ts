import type { Repeat, Task } from './types'
import { addDays, fromKey, toKey } from './dates'
import { isDate } from './tasks'

type Scheduled = Pick<Task, 'when'>

const addMonths = (date: Date, months: number) => {
  const day = date.getDate()
  const result = new Date(date.getFullYear(), date.getMonth() + months, 1)
  // the 31st becomes the last day of a shorter month instead of spilling over
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate()
  result.setDate(Math.min(day, lastDay))
  return result
}

const step = (date: Date, repeat: Repeat) => {
  switch (repeat.unit) {
    case 'day':
      return addDays(date, repeat.every)
    case 'week':
      return addDays(date, repeat.every * 7)
    case 'month':
      return addMonths(date, repeat.every)
    case 'year':
      return addMonths(date, repeat.every * 12)
  }
}

/**
 * The date of the next occurrence once this one is done: one step on from its
 * own date ('when'), or from the day it was completed ('completion').
 * A schedule that fell behind skips ahead to the first date after today.
 */
export const nextOccurrence = (task: Scheduled, repeat: Repeat, today: Date) => {
  const base = repeat.from === 'when' && isDate(task.when) ? fromKey(task.when) : today
  let next = step(base, repeat)
  while (repeat.from === 'when' && next <= today) next = step(next, repeat)
  return toKey(next)
}

/** The deadline moves by the same distance the date did */
export const shiftDeadline = (task: Task, nextWhen: string) => {
  if (!task.deadline || !isDate(task.when)) return task.deadline
  const offset = Math.round((fromKey(task.deadline).getTime() - fromKey(task.when).getTime()) / 86_400_000)
  return toKey(addDays(fromKey(nextWhen), offset))
}

const UNIT_LABEL: Record<Repeat['unit'], [string, string]> = {
  day: ['day', 'days'],
  week: ['week', 'weeks'],
  month: ['month', 'months'],
  year: ['year', 'years'],
}

/** "Every week", "Every 3 days after completion" */
export const describeRepeat = (repeat: Repeat) => {
  const [one, many] = UNIT_LABEL[repeat.unit]
  const every = repeat.every === 1 ? `Every ${one}` : `Every ${repeat.every} ${many}`
  return repeat.from === 'completion' ? `${every} after completion` : every
}
