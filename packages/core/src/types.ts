/**
 * The Things-style hierarchy: areas hold projects, projects hold tasks.
 * A task can also sit directly in an area, or in no list at all (the Inbox).
 * Firestore keeps each as its own collection under users/{uid}/.
 */

export type Area = {
  id: string
  title: string
  /** missing on areas made before colours existed; see areaColor() */
  color?: string
  emoji?: string
  /** sort key; lower comes first */
  order: number
}

export type Project = {
  id: string
  title: string
  notes?: string
  areaId?: string
  /** also the project's colour as a calendar */
  color: string
  emoji?: string
  order: number
  /** finished projects leave the sidebar and show in the Logbook */
  completedAt?: string
}

export type Heading = {
  id: string
  projectId: string
  title: string
  order: number
}

export type ChecklistItem = {
  id: string
  title: string
  done: boolean
}

/** "Every <every> <unit>s", counted from the task's date or from when it was completed */
export type Repeat = {
  every: number
  unit: 'day' | 'week' | 'month' | 'year'
  from: 'when' | 'completion'
}

/** A date (yyyy-mm-dd), or 'someday' for the Someday list */
export type When = string

export type Task = {
  id: string
  title: string
  notes?: string
  /** set when the task belongs to a project (the project carries the area) */
  projectId?: string
  /** a section inside the project */
  headingId?: string
  /** set only for tasks that sit directly in an area */
  areaId?: string
  /** the day to work on it (Today/Upcoming/calendar), or 'someday'; none = Anytime */
  when?: When
  /** HH:mm, places the task in the calendar's day */
  time?: string
  /** minutes, how tall the task is in the week view */
  duration?: number
  /** yyyy-mm-dd, the day it must be done by */
  deadline?: string
  checklist?: ChecklistItem[]
  repeat?: Repeat
  /** manual sort key within its list; lower comes first */
  order: number
  completed: boolean
  completedAt?: string
  /** in the Trash since then */
  deletedAt?: string
  createdAt?: string
  updatedAt?: string
}

export type TaskDraft = Pick<
  Task,
  'title' | 'notes' | 'projectId' | 'headingId' | 'areaId' | 'when' | 'time' | 'duration' | 'deadline' | 'checklist' | 'repeat'
>

/**
 * A free-form page, written as markdown (see notes.ts for the blocks it holds).
 * It belongs to a project or an area; with neither (or once its list is gone) it shows in the Inbox.
 */
export type Note = {
  id: string
  title: string
  body: string
  projectId?: string
  areaId?: string
  /** the day it's for, yyyy-mm-dd: it shows in Today, Upcoming and the Calendar on that day */
  when?: string
  createdAt: string
  updatedAt: string
}

export type ProjectDraft =Pick<Project, 'title' | 'notes' | 'areaId' | 'color' | 'emoji'>

export type AreaDraft = { title: string; color: string; emoji?: string }

export type View =
  | 'inbox'
  | 'today'
  | 'calendar'
  | 'upcoming'
  | 'anytime'
  | 'someday'
  | 'logbook'
  | 'trash'
  | `area:${string}`
  | `project:${string}`
  | `note:${string}`
