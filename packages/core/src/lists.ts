import type { Area, Heading, Project, Task } from './types'

/** List colours: the only colour in the app, so they're clear against the neutral dark UI */
export const PROJECT_COLORS = [
  '#7aa2f7',
  '#b39af0',
  '#5cc8b8',
  '#8cc07a',
  '#e8c468',
  '#ef9a5e',
  '#ef7f9a',
  '#6cc4ee',
]

/** The Inbox as a calendar: tasks that are in no project */
export const INBOX_CALENDAR = 'inbox'
export const INBOX_COLOR = '#8f98a5'

export const byOrder = <T extends { order: number }>(a: T, b: T) => a.order - b.order

/** Which calendar a dated task shows on: its project, or the Inbox */
export const calendarOf = (task: Task) => task.projectId ?? INBOX_CALENDAR

export type Lists = {
  areas: Area[]
  /** projects still open, in sidebar order */
  projects: Project[]
  completedProjects: Project[]
  headings: Heading[]
  headingsOf: (projectId: string) => Heading[]
  projectById: Map<string, Project>
  areaById: Map<string, Area>
  colorOf: (task: Task) => string
}

/** An area's colour; areas from before colours existed get a steady one from their id */
export const areaColor = (area: Area) => {
  if (area.color) return area.color
  const hash = [...area.id].reduce((sum, char) => sum + char.charCodeAt(0), 0)
  return PROJECT_COLORS[hash % PROJECT_COLORS.length]
}

export const buildLists = (areas: Area[], projects: Project[], headings: Heading[]): Lists => {
  const projectById = new Map(projects.map((project) => [project.id, project]))
  const areaById = new Map(areas.map((area) => [area.id, area]))
  const sortedHeadings = [...headings].sort(byOrder)
  return {
    areas: [...areas].sort(byOrder),
    projects: projects.filter((project) => !project.completedAt).sort(byOrder),
    completedProjects: projects
      .filter((project) => project.completedAt)
      .sort((a, b) => b.completedAt!.localeCompare(a.completedAt!)),
    headings: sortedHeadings,
    headingsOf: (projectId) => sortedHeadings.filter((heading) => heading.projectId === projectId),
    projectById,
    areaById,
    // a task takes its project's colour, else its area's
    colorOf: (task) => {
      if (task.projectId) return projectById.get(task.projectId)?.color ?? INBOX_COLOR
      const area = task.areaId ? areaById.get(task.areaId) : undefined
      return area ? areaColor(area) : INBOX_COLOR
    },
  }
}

/** The next colour no list uses yet, cycling once all are taken */
export const nextColor = (used: (string | undefined)[]) =>
  PROJECT_COLORS.find((color) => !used.includes(color)) ?? PROJECT_COLORS[used.length % PROJECT_COLORS.length]

/** A handful of emoji to pick from; any other can be typed */
export const EMOJI_CHOICES = [
  '💼', '🏠', '❤️', '🧘', '📚', '🎓', '💡', '🚀',
  '🎨', '🎵', '📷', '✈️', '🌱', '🏃', '🍳', '🛒',
  '💰', '📈', '🧾', '🛠️', '💻', '📱', '🎮', '⚽',
  '🐶', '👶', '🎁', '🗓️', '✍️', '🧠', '☕', '🌍',
]

/** Keeps only the first emoji of whatever was typed or pasted */
export const firstEmoji = (text: string) => {
  const [first] = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text.trim())
  return first && /\p{Extended_Pictographic}/u.test(first.segment) ? first.segment : undefined
}
