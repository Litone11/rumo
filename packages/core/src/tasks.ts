import type { Note, Task } from './types'
import { addDays, toKey } from './dates'
import { calendarOf } from './lists'

/**
 * Which list a task shows in, following Things:
 *   Inbox    – no list and no date yet
 *   Today    – dated today or earlier, or due by today
 *   Upcoming – dated after today
 *   Anytime  – in a list, not dated in the future and not Someday
 *   Someday  – parked for later
 * Trashed tasks show only in the Trash.
 */

export const SOMEDAY = 'someday'

/** To-dos as plain text, for the share sheet: title, notes, then the steps ticked or not */
export const shareText = (items: Pick<Task, 'title' | 'notes' | 'checklist'>[]) =>
  items
    .map((task) =>
      [task.title, task.notes, ...(task.checklist ?? []).map((step) => `${step.done ? '☑' : '☐'} ${step.title}`)]
        .filter(Boolean)
        .join('\n'),
    )
    .join('\n\n')

export const isDate = (when?: string): when is string => Boolean(when) && when !== SOMEDAY

const alive = (task: Task) => !task.deletedAt
const open = (task: Task) => alive(task) && !task.completed

/** Manual order first; tasks from before manual ordering fall back to creation time */
export const byOrder = (a: { order?: number; createdAt?: string }, b: { order?: number; createdAt?: string }) =>
  (a.order ?? 0) - (b.order ?? 0) || (a.createdAt ?? '').localeCompare(b.createdAt ?? '')

const byWhenAndTime = (a: Task, b: Task) =>
  (a.when ?? '9999').localeCompare(b.when ?? '9999') ||
  (a.time ?? '99:99').localeCompare(b.time ?? '99:99') ||
  byOrder(a, b)

const openFirst = (a: Task, b: Task) => Number(a.completed) - Number(b.completed)

export const isInbox = (task: Task) => open(task) && !task.when && !task.projectId && !task.areaId

export const isToday = (task: Task, todayKey: string) => {
  if (!open(task)) return false
  return (isDate(task.when) && task.when <= todayKey) || (Boolean(task.deadline) && task.deadline! <= todayKey)
}

export const isUpcoming = (task: Task, todayKey: string) => open(task) && isDate(task.when) && task.when > todayKey

export const isSomeday = (task: Task) => open(task) && task.when === SOMEDAY

export const isAnytime = (task: Task, todayKey: string) =>
  open(task) &&
  Boolean(task.projectId || task.areaId) &&
  task.when !== SOMEDAY &&
  !(isDate(task.when) && task.when > todayKey)

export const selectInbox = (tasks: Task[]) => tasks.filter(isInbox).sort(byOrder)

export const selectToday = (tasks: Task[], todayKey: string) => tasks.filter((task) => isToday(task, todayKey)).sort(byOrder)

/**
 * What's been finished in a list, newest first, for the toggle at the end of
 * its page: a project's or an area's, the Inbox's, and in Today what was done
 * today. Other pages have none, as the Logbook has it all.
 */
export const selectCompleted = (tasks: Task[], view: string, todayKey: string) => {
  const inPage = (task: Task) => {
    if (view === 'inbox') return !task.when && !task.projectId && !task.areaId
    if (view === 'today') return task.completedAt?.slice(0, 10) === todayKey && (isDate(task.when) || Boolean(task.deadline))
    if (view.startsWith('project:')) return task.projectId === view.slice(8)
    if (view.startsWith('area:')) return task.areaId === view.slice(5) && !task.projectId
    return false
  }
  return tasks
    .filter((task) => alive(task) && task.completed && inPage(task))
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
}

export const selectSomeday = (tasks: Task[]) => tasks.filter(isSomeday).sort(byOrder)

export const selectLogbook = (tasks: Task[]) =>
  tasks
    .filter((task) => alive(task) && task.completed)
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))

export const selectTrash = (tasks: Task[]) =>
  tasks.filter((task) => task.deletedAt).sort((a, b) => b.deletedAt!.localeCompare(a.deletedAt!))

// Upcoming, as in Things: each of the next days on its own, then the coming months, then whole years
const UPCOMING_DAYS = 8
const UPCOMING_MONTHS = 4

export type UpcomingSection =
  | { kind: 'day'; id: string; date: Date; tasks: Task[] }
  | { kind: 'month'; id: string; date: Date; tasks: Task[] }
  | { kind: 'year'; id: string; year: number; tasks: Task[] }

/**
 * Upcoming's sections: tomorrow and the days after it one by one (shown even
 * when empty), the next months each on their own, and later dates by year.
 */
export const selectUpcoming = (tasks: Task[], today: Date, otherDates: string[] = []): UpcomingSection[] => {
  const todayKey = toKey(today)
  const upcoming = tasks.filter((task) => isUpcoming(task, todayKey)).sort(byWhenAndTime)

  const days = Array.from({ length: UPCOMING_DAYS }, (_, index) => addDays(today, index + 1))
  const lastDay = toKey(days[days.length - 1])
  const sections: UpcomingSection[] = days.map((date) => ({
    kind: 'day',
    id: toKey(date),
    date,
    tasks: upcoming.filter((task) => task.when === toKey(date)),
  }))

  const firstMonth = new Date(days[days.length - 1].getFullYear(), days[days.length - 1].getMonth(), 1)
  // the last day's own month (what's left of it), then the next few
  const months = Array.from({ length: UPCOMING_MONTHS + 1 }, (_, index) =>
    new Date(firstMonth.getFullYear(), firstMonth.getMonth() + index, 1),
  )
  months.forEach((month, index) => {
    const start = toKey(month)
    const end = toKey(new Date(month.getFullYear(), month.getMonth() + 1, 1))
    const items = upcoming.filter((task) => task.when! > lastDay && task.when! >= start && task.when! < end)
    // the first month is only the days left after the single days; skip it if none are left
    if (index === 0 && end <= toKey(addDays(days[days.length - 1], 1))) return
    sections.push({ kind: 'month', id: `month:${start.slice(0, 7)}`, date: month, tasks: items })
  })

  const after = toKey(new Date(firstMonth.getFullYear(), firstMonth.getMonth() + UPCOMING_MONTHS + 1, 1))
  const years = new Map<number, Task[]>()
  for (const task of upcoming.filter((item) => item.when! >= after)) {
    const year = Number(task.when!.slice(0, 4))
    years.set(year, [...(years.get(year) ?? []), task])
  }
  // a later year can be there for what isn't a to-do (a note's day)
  for (const date of otherDates) {
    const year = Number(date.slice(0, 4))
    if (date >= after && !years.has(year)) years.set(year, [])
  }
  for (const [year, items] of [...years].sort(([a], [b]) => a - b)) sections.push({ kind: 'year', id: `year:${year}`, year, tasks: items })

  return sections
}

/** Anytime tasks keyed by their list ('project:<id>' or 'area:<id>') */
export const selectAnytime = (tasks: Task[], todayKey: string) => {
  const lists = new Map<string, Task[]>()
  for (const task of tasks.filter((item) => isAnytime(item, todayKey)).sort(byOrder)) {
    const key = task.projectId ? `project:${task.projectId}` : `area:${task.areaId}`
    lists.set(key, [...(lists.get(key) ?? []), task])
  }
  return lists
}

/** Open tasks that sit directly in the area (its projects' tasks live in the projects) */
export const selectArea = (tasks: Task[], areaId: string) =>
  tasks.filter((task) => open(task) && task.areaId === areaId && !task.projectId).sort(byOrder)

/** A project's open tasks, in manual order (grouped into headings by the view) */
export const selectProject = (tasks: Task[], projectId: string) =>
  tasks.filter((task) => open(task) && task.projectId === projectId).sort(byOrder)

/** Share of a project's tasks that are done, 0–1 (0 for an empty project) */
export const progressOf = (tasks: Task[], projectId: string) => {
  const own = tasks.filter((task) => alive(task) && task.projectId === projectId)
  return own.length === 0 ? 0 : own.filter((task) => task.completed).length / own.length
}

/** Tasks on the calendars that aren't hidden */
export const onCalendars = <T extends Pick<Task, 'projectId'>>(items: T[], hidden: Set<string>) =>
  items.filter((item) => !hidden.has(calendarOf(item)))

export const search = (tasks: Task[], query: string) => {
  const q = query.trim().toLowerCase()
  if (!q) return []
  return tasks
    .filter(
      (task) =>
        alive(task) &&
        (task.title.toLowerCase().includes(q) ||
          task.notes?.toLowerCase().includes(q) ||
          task.checklist?.some((item) => item.title.toLowerCase().includes(q))),
    )
    .sort((a, b) => openFirst(a, b) || byOrder(a, b))
}

/** Open, dated tasks keyed by day, for the calendar */
export const groupByDate = (tasks: Task[]) => {
  const map = new Map<string, Task[]>()
  for (const task of tasks) {
    if (!open(task) || !isDate(task.when)) continue
    map.set(task.when, [...(map.get(task.when) ?? []), task])
  }
  for (const list of map.values()) list.sort(byWhenAndTime)
  return map
}

/** Notes with a day, keyed by it. A note has nothing to finish, so unlike a to-do it stays on its own day */
export const notesByDate = (notes: Note[]) => {
  const map = new Map<string, Note[]>()
  for (const note of notes) if (note.when) map.set(note.when, [...(map.get(note.when) ?? []), note])
  return map
}

/** The days to come that have notes, so Upcoming has a section for each even with no to-dos */
export const noteDates = (notes: Note[], todayKey: string) =>
  [...new Set(notes.flatMap((note) => (note.when && note.when > todayKey ? [note.when] : [])))].sort()

/** The notes in each of Upcoming's sections, by its id: a day, a month or a year */
export const notesInUpcoming = (notes: Note[], sections: UpcomingSection[], todayKey: string) => {
  const ids = new Set(sections.map((section) => section.id))
  const map = new Map<string, Note[]>()
  const dated = notes.filter((note) => note.when && note.when > todayKey).sort((a, b) => a.when!.localeCompare(b.when!))
  for (const note of dated) {
    const id = [note.when!, `month:${note.when!.slice(0, 7)}`, `year:${note.when!.slice(0, 4)}`].find((candidate) => ids.has(candidate))
    if (id) map.set(id, [...(map.get(id) ?? []), note])
  }
  return map
}

/**
 * Open tasks keyed by their deadline day, for the calendar. A task due on the
 * day it's planned for already shows there, so it isn't listed twice.
 */
export const groupDeadlinesByDate = (tasks: Task[]) => {
  const map = new Map<string, Task[]>()
  for (const task of tasks) {
    if (!open(task) || !task.deadline || task.deadline === task.when) continue
    map.set(task.deadline, [...(map.get(task.deadline) ?? []), task])
  }
  return map
}

/** The order value that puts an item between two neighbours (either may be missing) */
export const orderBetween = (before?: number, after?: number) => {
  if (before === undefined && after === undefined) return Date.now()
  if (before === undefined) return after! - 1024
  if (after === undefined) return before + 1024
  return (before + after) / 2
}
