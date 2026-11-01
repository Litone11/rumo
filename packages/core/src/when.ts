import { formatRelative } from './dates'
import { isDate, SOMEDAY } from './tasks'
import type { Repeat } from './types'

export type WhenValue = {
  when?: string
  time?: string
  duration?: number
  repeat?: Repeat
}

/** How a When value reads: "Today", "Fri 30 Oct, 10:00", "Someday" */
export const describeWhen = (value: WhenValue, today: Date) => {
  if (value.when === SOMEDAY) return 'Someday'
  if (!isDate(value.when)) return ''
  const day = formatRelative(value.when, today)
  return value.time ? `${day}, ${value.time}` : day
}
