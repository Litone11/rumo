import type { Repeat } from './types'
import { addDays, toKey, weekdayIndex } from './dates'
import { SOMEDAY } from './tasks'

/** What a typed date means: a day (or Someday), maybe a time, maybe a repeat */
export type ParsedWhen = { when: string; time?: string; repeat?: Repeat }

// Monday = 0, in English and Portuguese, short and long
const WEEKDAYS: Record<string, number> = {
  mon: 0, monday: 0, seg: 0, segunda: 0,
  tue: 1, tues: 1, tuesday: 1, ter: 1, terca: 1,
  wed: 2, wednesday: 2, qua: 2, quarta: 2,
  thu: 3, thur: 3, thurs: 3, thursday: 3, qui: 3, quinta: 3,
  fri: 4, friday: 4, sex: 4, sexta: 4,
  sat: 5, saturday: 5, sab: 5, sabado: 5,
  sun: 6, sunday: 6, dom: 6, domingo: 6,
}

const MONTHS: Record<string, number> = {
  jan: 0, january: 0, janeiro: 0,
  feb: 1, february: 1, fev: 1, fevereiro: 1,
  mar: 2, march: 2, marco: 2,
  apr: 3, april: 3, abr: 3, abril: 3,
  may: 4, mai: 4, maio: 4,
  jun: 5, june: 5, junho: 5,
  jul: 6, july: 6, julho: 6,
  aug: 7, august: 7, ago: 7, agosto: 7,
  sep: 8, sept: 8, september: 8, set: 8, setembro: 8,
  oct: 9, october: 9, out: 9, outubro: 9,
  nov: 10, november: 10, novembro: 10,
  dec: 11, december: 11, dez: 11, dezembro: 11,
}

const UNITS: Record<string, Repeat['unit']> = {
  day: 'day', days: 'day', dia: 'day', dias: 'day',
  week: 'week', weeks: 'week', semana: 'week', semanas: 'week',
  month: 'month', months: 'month', mes: 'month', meses: 'month',
  year: 'year', years: 'year', ano: 'year', anos: 'year',
}

const ADVERBS: Record<string, Repeat['unit']> = {
  daily: 'day', diariamente: 'day', weekly: 'week', semanalmente: 'week',
  monthly: 'month', mensalmente: 'month', yearly: 'year', anualmente: 'year',
}

// lower case, accents off ("amanhã" → "amanha", "sábado" → "sabado")
const normalise = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim()

/** The coming such weekday (a week on if it's today); "next" means the one in next week */
const nextWeekday = (today: Date, weekday: number, inNextWeek = false) => {
  if (inNextWeek) return addDays(today, 7 - weekdayIndex(today) + weekday)
  const diff = (weekday - weekdayIndex(today) + 7) % 7
  return addDays(today, diff === 0 ? 7 : diff)
}

const addMonths = (date: Date, months: number) => new Date(date.getFullYear(), date.getMonth() + months, date.getDate())

/** A day/month with no year means the next time that date comes round */
const upcomingDate = (today: Date, month: number, day: number) => {
  const date = new Date(today.getFullYear(), month, day)
  if (date.getMonth() !== month) return undefined
  return date < today ? new Date(today.getFullYear() + 1, month, day) : date
}

/** Pulls a time ("10am", "10:30", "18h", "at 9") out of the text */
const takeTime = (text: string): [string | undefined, string] => {
  const pattern = /(?:\b(?:at|as|às)\s+)?\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|h)\b|\b(?:at|as)\s+(\d{1,2})(?::(\d{2}))?\b|\b(\d{1,2}):(\d{2})\b/
  const match = text.match(pattern)
  if (!match) return [undefined, text]
  let hour = Number(match[1] ?? match[4] ?? match[6])
  const minute = Number(match[2] ?? match[5] ?? match[7] ?? 0)
  const meridiem = match[3]
  if (meridiem === 'pm' && hour < 12) hour += 12
  if (meridiem === 'am' && hour === 12) hour = 0
  if (hour > 23 || minute > 59) return [undefined, text]
  const time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
  return [time, text.replace(match[0], ' ').replace(/\s+/g, ' ').trim()]
}

/** The day part: today, tomorrow, fri, next week, in 3 days, 3 dec, 3/12, 2026-12-03… */
const parseDay = (text: string, today: Date): Date | 'someday' | undefined => {
  if (!text) return undefined
  if (['today', 'tod', 'hoje', 'now'].includes(text)) return today
  if (['tomorrow', 'tom', 'tmr', 'tmrw', 'amanha'].includes(text)) return addDays(today, 1)
  if (['someday', 'later', 'um dia', 'algum dia'].includes(text)) return SOMEDAY
  if (['next week', 'proxima semana'].includes(text)) return nextWeekday(today, 0)
  if (['next month', 'proximo mes'].includes(text)) return new Date(today.getFullYear(), today.getMonth() + 1, 1)
  if (['weekend', 'this weekend', 'fim de semana'].includes(text)) return nextWeekday(today, 5)

  const weekday = text.match(/^(?:(next|proxima|proximo)\s+)?([a-z]+)$/)
  if (weekday && WEEKDAYS[weekday[2]] !== undefined) {
    return nextWeekday(today, WEEKDAYS[weekday[2]], Boolean(weekday[1]))
  }

  const relative = text.match(/^(?:in|em|daqui a)\s+(\d+)\s+([a-z]+)$/)
  if (relative && UNITS[relative[2]]) {
    const amount = Number(relative[1])
    switch (UNITS[relative[2]]) {
      case 'day':
        return addDays(today, amount)
      case 'week':
        return addDays(today, amount * 7)
      case 'month':
        return addMonths(today, amount)
      case 'year':
        return addMonths(today, amount * 12)
    }
  }

  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]))

  // day first, as written in Portugal: 3/12, 3/12/2027
  const numeric = text.match(/^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?$/)
  if (numeric) {
    const [, day, month, year] = numeric
    if (year) return new Date(Number(year.length === 2 ? `20${year}` : year), Number(month) - 1, Number(day))
    return upcomingDate(today, Number(month) - 1, Number(day))
  }

  const named = text.match(/^(\d{1,2})(?:st|nd|rd|th)?\s*(?:de\s+)?([a-z]+)$|^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?$/)
  if (named) {
    const day = Number(named[1] ?? named[4])
    const month = MONTHS[named[2] ?? named[3]]
    if (month !== undefined) return upcomingDate(today, month, day)
  }

  return undefined
}

/**
 * Reads a typed date such as "tomorrow", "fri 10am", "in 2 weeks", "3 dec",
 * "every monday" or "amanhã às 18h". Returns undefined when it can't tell.
 */
export function parseWhen(input: string, today: Date): ParsedWhen | undefined {
  let text = normalise(input)
  if (!text) return undefined

  let repeat: Repeat | undefined
  const every = text.match(/^(?:every|cada|todas? as?|todos? os?)\s+(?:(\d+)\s+)?([a-z]+)(.*)$/)
  if (every) {
    const [, count, word, rest] = every
    if (UNITS[word]) {
      repeat = { every: Number(count ?? 1), unit: UNITS[word], from: 'when' }
      text = rest.trim()
    } else if (WEEKDAYS[word] !== undefined) {
      repeat = { every: Number(count ?? 1), unit: 'week', from: 'when' }
      text = `${word}${rest}`.trim()
    }
  } else {
    const [first, ...rest] = text.split(' ')
    if (ADVERBS[first]) {
      repeat = { every: 1, unit: ADVERBS[first], from: 'when' }
      text = rest.join(' ')
    }
  }

  const [time, rest] = takeTime(text)
  const day = parseDay(rest, today)

  if (day === SOMEDAY) return repeat || time ? undefined : { when: SOMEDAY }
  if (day) return { when: toKey(day), time, repeat }
  // only a time or a repeat: starting today
  if (!rest && (time || repeat)) return { when: toKey(today), time, repeat }
  return undefined
}
