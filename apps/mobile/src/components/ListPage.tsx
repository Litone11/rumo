import { addDays, formatLong, formatRelative, fromKey, toKey } from '@rumo/core/dates'
import * as db from '@rumo/core/db'
import { areaColor, nextColor } from '@rumo/core/lists'
import {
  groupByDate,
  groupDeadlinesByDate,
  isDate,
  orderBetween,
  progressOf,
  selectAnytime,
  selectArea,
  selectInbox,
  selectLogbook,
  selectProject,
  selectSomeday,
  selectCompleted,
  selectToday,
  selectTrash,
  notesByDate,
  SOMEDAY,
  shareText,
} from '@rumo/core/tasks'
import type { Note, Project, Task, TaskDraft, View as ListView } from '@rumo/core/types'
import * as Haptics from 'expo-haptics'
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { Keyboard, LayoutAnimation, Platform, Pressable, SectionList, Share, StyleSheet, useWindowDimensions, View } from 'react-native'
import { GestureDetector } from 'react-native-gesture-handler'
import { Easing, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Library } from '../library'
import { createList } from '../lists'
import { colors, tint } from '../theme'
import { ActionBar, BAR_HEIGHT, COMPACT_WIDTH, useBarBottom } from './ActionBar'
import { BuiltInIcon, type BuiltIn } from './BuiltInIcon'
import { DotsIcon, Icon } from './Icons'
import { InlineTitle } from './InlineTitle'
import { ListIcon } from './ListIcon'
import { DatedNotes } from './DatedNotes'
import {
  CarriedRow,
  DropGhost,
  dropSlots,
  GAP,
  headingSlots,
  hideGhost,
  ListCell,
  MagicPlus,
  moveGhost,
  nearestSlot,
  Shifted,
  ShiftProvider,
  useDragShift,
  useHoldToCarry,
  type DropSlot,
  type RowCarry,
  type RowGap,
} from './MagicPlus'
import { MonthCalendar } from './MonthCalendar'
import { PillButton, RoundButton } from './RoundButton'
import { ActionsSheet, ListLookSheet, MoveSheet, PopoverMenu, QuickFind, RepeatSheet, WhenSheet, type SheetAction } from './Sheets'
import { draftOf, TaskEditor, type TaskDefaults, type TaskEditorHandle } from './TaskEditor'
import { TaskRow, todayContext } from './TaskRow'
import { Text } from './Text'

/** A run of tasks under an optional title: a heading, a day, a list */
type Section = {
  key: string
  title?: string
  badge?: ReactNode
  /**
   * The Calendar's next days get a big day number; a project's headings are
   * coloured capitals that can be renamed; a list's group links to the list
   */
  variant?: 'day' | 'heading' | 'list' | 'calendar'
  /** a list group's own list */
  target?: ListView
  /** the notes for this day, under its title */
  notes?: Note[]
  /** in the Calendar's agenda: the month or year this day starts */
  checkpoint?: string
  /** beside a month's title: which of its days it covers, if not all */
  range?: string
  /** just a coming month's mark, with nothing in it: no day of its own */
  blank?: boolean
  /** there's nothing under this heading, so it's drawn fainter */
  quiet?: boolean
  data: Task[]
}

type Page = {
  title: string
  icon: ReactNode
  subtitle?: string
  sections: Section[]
  emptyText?: string
  /** the small line under a task's title */
  context?: (task: Task) => string | undefined
  showStar?: boolean
  showDate?: boolean
  /** an area's projects, or the Logbook's finished ones, listed under the tasks */
  projects?: Project[]
  /** what a new task made here starts with; none where tasks can't be added */
  defaults?: TaskDefaults
  /** the colour of a project's headings */
  accent?: string
  /**
   * held under the top bar while the to-dos scroll: the Calendar's month. The
   * panel then takes over the top of the screen, with the page's buttons in it
   */
  pinned?: (top: { start: ReactNode; end: ReactNode; compact: boolean }) => ReactNode
  /** the notes for this page's day, under its title */
  notes?: Note[]
  /** projects and areas are renamed in place, by editing the title */
  rename?: (title: string) => void
  /** and given an emoji and a colour, from their icon */
  look?: {
    kind: 'project' | 'area'
    color: string
    emoji?: string
    progress?: number
    save: (look: { color: string; emoji: string | undefined }) => void
  }
}

/** Where in the list a to-do dragged in by the + goes */
type Placed = { sectionKey: string; index: number; order: number }

/** A task open in place: an existing one, or a new one, at the end of the list or where the + was dropped */
type Editing = { taskId?: string; defaults: TaskDefaults; at?: Placed; key: number }

/**
 * A sheet over the list: When, Move, a deadline or a repeat for some to-dos
 * (one swiped right, or the selected ones), the selection's … menu, the
 * list's menu, or Quick Find
 */
type Overlay =
  | { kind: 'when' | 'move' | 'deadline' | 'repeat'; tasks: Task[] }
  | { kind: 'popover'; groups: SheetAction[][]; right?: number }
  | { kind: 'menu'; title: string; actions: SheetAction[] }
  | { kind: 'find' }
  | { kind: 'look' }
  | null

const weekdayName = new Intl.DateTimeFormat('en-GB', { weekday: 'long' })
const monthName = new Intl.DateTimeFormat('en-GB', { month: 'long' })

const single = (tasks: Task[]): Section[] => [{ key: 'all', data: tasks }]

const NEW_HEADING = 'New heading'

// the row standing in for a to-do being placed, until the real one arrives
const NEW_ROW = '__new__'

// let go this close to the corner it came from, the + just goes home
const HOME_RADIUS = 56
// near the list's top and bottom edges it scrolls, faster the closer the + gets
const EDGE = 80
const EDGE_SPEED = 11

// how long a let-go row takes to reach its place, and how long to wait for its save to come back before giving up on it
const LANDING = 170
const SAVE_WAIT = 1500
const LANDED = { duration: LANDING, easing: Easing.out(Easing.cubic) }

type CarriedKind = 'task' | 'heading'

/** A held row's gap, what stands in for the row, and the save whose return ends it all */
type Carried = RowGap & { rows: Task[]; heading?: string; awaited?: { kind: CarriedKind; id: string; order: number } }

const noop = () => {}

// the coming months the agenda lists one by one, even empty, before it goes by years
const AGENDA_MONTHS = 12
// the agenda is scrolled to by where its days are, so they're all drawn from the start
const AGENDA_CELLS = 400
// and the time a jump to a day takes, while its scrolling doesn't count as the person's
const AGENDA_JUMP_MS = 450

const isDueSection = (section: { key: string }) => section.key.endsWith(':due')

/** A single day, as in Things: its big number, and beside it a line with the day's name under it */
function DayHeading({ number, title, quiet }: { number: ReactNode; title?: string; quiet?: boolean }) {
  return (
    <View style={styles.dayHeading}>
      {number}
      <View style={styles.dayLine}>
        <Text role="heading" style={[styles.dayName, quiet && styles.headingQuiet]}>
          {title}
        </Text>
      </View>
    </View>
  )
}

/** A month or a year, as in Things: a line above it, its name, and which of its days it covers if not all */
function MonthHeading({ title, range, quiet }: { title?: string; range?: string; quiet?: boolean }) {
  return (
    <View style={styles.monthHeading}>
      <Text role="heading" style={[styles.monthName, quiet && styles.headingQuiet]}>
        {title}
      </Text>
      {range ? <Text style={[styles.monthName, styles.monthRange]}>{range}</Text> : null}
    </View>
  )
}

/** A project's heading: hold it to carry it, with its to-dos, to another place among the headings */
function HeadingHeader({ id, carry, children }: { id: string; carry?: RowCarry; children: ReactNode }) {
  const hold = useHoldToCarry('heading', id, carry)
  return (
    <GestureDetector gesture={hold}>
      <View collapsable={false} style={styles.sectionHeader}>
        {children}
      </View>
    </GestureDetector>
  )
}

// pulled this far past the top, the list opens Quick Find, as in Things
const PULL_TO_FIND = 70

// a to-do opening into its card, or closing, with the list flowing around it as in Things
const SMOOTH = {
  duration: 320,
  create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
  update: { type: LayoutAnimation.Types.spring, springDamping: 0.86 },
  delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
}
const smoothly = () => LayoutAnimation.configureNext(SMOOTH)

/** One list, full screen, as Things shows it on iPhone */
export function ListPage({
  uid,
  view,
  library,
  today,
  fresh = false,
  notes,
  onDragging,
  onBack,
  onNavigate,
  onOpenNote,
}: {
  uid: string
  view: ListView
  library: Library
  today: Date
  /** a list just made: its name is selected, ready to type */
  fresh?: boolean
  /** a list with notes beside it: the button that shows them */
  notes?: { onShow: () => void }
  /** the + is being dragged, or a to-do touched: the page around this one shouldn't swipe meanwhile */
  onDragging?: (dragging: boolean) => void
  onBack: () => void
  onNavigate: (view: ListView) => void
  onOpenNote: (note: Library['notes'][number]) => void
}) {
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const barBottom = useBarBottom()
  const todayKey = toKey(today)
  const { tasks, projects, projectById, areaById, headingsOf } = library
  const [editing, setEditing] = useState<Editing | null>(null)
  const [overlay, setOverlay] = useState<Overlay>(null)
  // to-dos picked by swiping left, for the action bar; tapping more adds them, as in Things
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [showLogged, setShowLogged] = useState(false)
  // the Calendar's chosen day, which the agenda under it follows and the other way round; new to-dos land on it
  const [day, setDay] = useState(todayKey)
  // a day picked on the calendar with nothing on it: it gets a place in the agenda to go to
  const [emptyDay, setEmptyDay] = useState<string | null>(null)
  const tasksByDate = useMemo(() => (view === 'calendar' ? groupByDate(tasks) : new Map<string, Task[]>()), [view, tasks])
  const notesOnDay = useMemo(() => notesByDate(library.notes), [library.notes])
  const deadlinesByDate = useMemo(
    () => (view === 'calendar' ? groupDeadlinesByDate(tasks) : new Map<string, Task[]>()),
    [view, tasks],
  )
  // a list just made shows its name field empty until it's first named
  const [unnamed] = useState(fresh)
  const [focusHeading, setFocusHeading] = useState<string | null>(null)
  const editor = useRef<TaskEditorHandle>(null)
  const list = useRef<SectionList<Task, Section>>(null)
  // a to-do just saved where it was dropped, held in its place until the real one comes back from the database
  const [landing, setLanding] = useState<{ task: Task; at: Placed } | null>(null)
  if (landing && tasks.some((task) => task.order === landing.at.order)) setLanding(null)

  // ─── Dragging the + ──────────────────────────────────────
  const shift = useDragShift()
  const listBox = useRef<ComponentRef<typeof View>>(null)
  const scrolled = useRef({ y: 0, viewport: 0, content: 0, header: 0, top: 0 })
  const drag = useRef<{
    active: boolean
    fingerY: number
    home: boolean
    armed: boolean
    slot: DropSlot | null
    /**
     * a held row being carried, rather than the +: its cells, how tall they are
     * together, and how the list stood at the lift (its layout moves with the gap)
     */
    carrying?: {
      kind: CarriedKind
      id: string
      sectionKey: string
      from: number
      end: number
      size: number
      cells: Map<number, { y: number; height: number }>
      top: number
      finger: number
      scroll: number
    }
    /** a let-go row is on its way to its place */
    settling?: ReturnType<typeof setTimeout>
    /** its save, made when it gets there; returns what to wait for */
    saving?: () => NonNullable<Carried['awaited']> | undefined
    timer?: ReturnType<typeof setInterval>
    keyboard?: { remove: () => void }
  }>({ active: false, fingerY: 0, home: true, armed: false, slot: null })
  const [carried, setCarried] = useState<Carried | null>(null)
  const [holding, setHolding] = useState(false)
  // its save is back, so the list is about to draw it in its new place: the gap and the float go in that same commit
  if (carried?.awaited) {
    const { kind, id, order } = carried.awaited
    const saved = kind === 'task' ? tasks.find((task) => task.id === id)?.order : library.headings.find((heading) => heading.id === id)?.order
    if (saved === order) setCarried(null)
  }

  const listName = useCallback(
    (task: Task) => {
      const item = task.projectId ? projectById.get(task.projectId) : task.areaId ? areaById.get(task.areaId) : undefined
      return item ? (item.emoji ? `${item.emoji} ${item.title}` : item.title) : undefined
    },
    [projectById, areaById],
  )

  // lists in sidebar order: loose projects, then each area followed by its projects
  const listOrder = useMemo(
    () => [
      ...projects.filter((item) => !item.areaId || !areaById.has(item.areaId)).map((item): ListView => `project:${item.id}`),
      ...library.areas.flatMap((item): ListView[] => [
        `area:${item.id}`,
        ...projects.filter((p) => p.areaId === item.id).map((p): ListView => `project:${p.id}`),
      ]),
    ],
    [projects, areaById, library.areas],
  )

  // The Calendar's agenda, set out like Things' Upcoming: today and the next seven days each with a big
  // number, even with nothing on them; then the coming months one by one, even empty, and whole years after
  // that, with each to-do saying its date. Under a month it's still a section per day (the calendar follows
  // those), just with no heading. What's due that day follows as a section of its own
  const agenda = useMemo((): Section[] => {
    if (view !== 'calendar') return []
    const from = toKey(new Date(today.getFullYear(), today.getMonth() - 1, 1))
    const tomorrowKey = toKey(addDays(today, 1))
    const weekEnd = toKey(addDays(today, 7))
    const near = Array.from({ length: 8 }, (_, ahead) => toKey(addDays(today, ahead)))
    const keys = [...tasksByDate.keys(), ...deadlinesByDate.keys(), ...notesOnDay.keys(), ...near, ...(emptyDay ? [emptyDay] : [])]
    const filled = new Set(keys.filter((key) => key >= from || key === emptyDay))
    // a coming month with nothing in it is still marked, by its first free day
    const blanks = new Set<string>()
    const afterWeek = toKey(addDays(today, 8))
    for (let ahead = 0; ahead <= AGENDA_MONTHS; ahead++) {
      const first = toKey(new Date(today.getFullYear(), today.getMonth() + ahead, 1))
      const next = toKey(new Date(today.getFullYear(), today.getMonth() + ahead + 1, 1))
      const start = first > afterWeek ? first : afterWeek
      if (start < next && ![...filled].some((key) => key >= start && key < next)) blanks.add(start)
    }
    const days = [...new Set([...filled, ...blanks])].sort()
    const lastMonth = toKey(new Date(today.getFullYear(), today.getMonth() + AGENDA_MONTHS + 1, 1))
    const monthLabel = (date: Date) => `${monthName.format(date)}${date.getFullYear() === today.getFullYear() ? '' : ` ${date.getFullYear()}`}`
    const groupOf = (key: string) => {
      // what's passed in this month is just earlier; another month goes by its name
      if (key < todayKey && key.slice(0, 7) === todayKey.slice(0, 7)) return 'Earlier'
      if (key >= lastMonth) return key.slice(0, 4)
      return monthLabel(fromKey(key))
    }
    let last: string | undefined
    return days.flatMap((key): Section[] => {
      const date = fromKey(key)
      const due = deadlinesByDate.get(key) ?? []
      const data = tasksByDate.get(key) ?? []
      const notes = notesOnDay.get(key)
      if (key >= todayKey && key <= weekEnd) {
        const quiet = data.length === 0 && due.length === 0 && !notes
        last = undefined
        return [
          {
            key,
            variant: 'day',
            quiet,
            badge: (
              <Text style={[styles.dayNumber, key === todayKey ? styles.agendaToday : quiet && styles.dayNumberEmpty]}>{date.getDate()}</Text>
            ),
            title: key === todayKey ? 'Today' : key === tomorrowKey ? 'Tomorrow' : weekdayName.format(date),
            notes,
            data,
          },
          ...(due.length
            ? [{ key: `${key}:due`, badge: <Text style={[styles.agendaDay, styles.agendaDue]}>DUE</Text>, variant: 'calendar' as const, data: due }]
            : []),
        ]
      }
      const group = groupOf(key)
      const checkpoint = group === last ? undefined : group
      last = group
      const blank = blanks.has(key)
      // the rest of the month the single days run into says which days it covers
      const partial = checkpoint && key > weekEnd && key.slice(0, 7) === weekEnd.slice(0, 7)
      const range = partial
        ? `${fromKey(weekEnd).getDate() + 1}–${new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()}`
        : undefined
      const shortDay = `${date.getDate()} ${monthLabel(date)}`
      return [
        {
          key,
          checkpoint,
          range,
          blank,
          quiet: blank,
          // the only day here that shows a heading is an empty one picked on the calendar, to have somewhere to be
          badge:
            key === emptyDay && !blank ? <Text style={styles.agendaDay}>{weekdayName.format(date).toUpperCase()}</Text> : undefined,
          title: shortDay,
          notes,
          variant: 'calendar',
          data,
        },
        ...(due.length
          ? [{ key: `${key}:due`, badge: <Text style={[styles.agendaDay, styles.agendaDue]}>DUE</Text>, title: shortDay, variant: 'calendar' as const, data: due }]
          : []),
      ]
    })
  }, [view, tasksByDate, deadlinesByDate, notesOnDay, emptyDay, today, todayKey])

  // set further down, once the list it scrolls is known; the calendar keeps calling this one
  const selectDayRef = useRef<(key: string) => void>(noop)

  const page = useMemo((): Page => {
    // tasks grouped under the list they belong to, each group linking to its list
    const groupByList = (items: Task[]): Section[] => {
      const byList = new Map<string, Task[]>()
      const loose: Task[] = []
      for (const task of items) {
        const key = task.projectId ? `project:${task.projectId}` : task.areaId ? `area:${task.areaId}` : undefined
        if (!key) loose.push(task)
        else byList.set(key, [...(byList.get(key) ?? []), task])
      }
      return [
        ...(loose.length ? [{ key: 'loose', data: loose }] : []),
        ...listOrder
          .filter((key) => byList.has(key))
          .map((key) => {
            const project = key.startsWith('project:') ? projectById.get(key.slice(8)) : undefined
            const area = project ? undefined : areaById.get(key.slice(5))
            const item = (project ?? area)!
            return {
              key,
              target: key,
              variant: 'list' as const,
              title: item.title,
              badge: (
                <ListIcon
                  color={tint(project ? project.color : areaColor(area!))}
                  emoji={item.emoji}
                  kind={project ? 'project' : 'area'}
                  progress={project ? progressOf(tasks, project.id) : 0}
                  size={24}
                />
              ),
              data: byList.get(key)!,
            }
          }),
      ]
    }

    if (view.startsWith('project:')) {
      const project = projectById.get(view.slice(8))
      if (project) {
        const own = selectProject(tasks, project.id)
        const headings = headingsOf(project.id)
        const known = new Set(headings.map((heading) => heading.id))
        return {
          title: project.title,
          subtitle: project.notes,
          accent: tint(project.color),
          icon: (
            <ListIcon color={tint(project.color)} emoji={project.emoji} kind="project" progress={progressOf(tasks, project.id)} size={34} />
          ),
          sections: [
            { key: 'none', data: own.filter((task) => !task.headingId || !known.has(task.headingId)) },
            ...headings.map((heading) => ({
              key: heading.id,
              title: heading.title,
              variant: 'heading' as const,
              data: own.filter((task) => task.headingId === heading.id),
            })),
          ],
          emptyText: 'No to-dos yet.',
          defaults: { projectId: project.id },
          rename: (title) =>
            db.updateProject(uid, project.id, {
              title,
              notes: project.notes,
              areaId: project.areaId,
              color: project.color,
              emoji: project.emoji,
            }),
          look: {
            kind: 'project',
            color: project.color,
            emoji: project.emoji,
            progress: progressOf(tasks, project.id),
            save: (look) => db.updateProject(uid, project.id, { title: project.title, notes: project.notes, areaId: project.areaId, ...look }),
          },
        }
      }
    }

    if (view.startsWith('area:')) {
      const area = areaById.get(view.slice(5))
      if (area) {
        const areaProjects = projects.filter((item) => item.areaId === area.id)
        return {
          title: area.title,
          icon: <ListIcon color={tint(areaColor(area))} emoji={area.emoji} kind="area" size={34} />,
          sections: single(selectArea(tasks, area.id)),
          emptyText: areaProjects.length ? undefined : 'No to-dos yet.',
          projects: areaProjects,
          defaults: { areaId: area.id },
          rename: (title) => db.updateArea(uid, area.id, { title, color: areaColor(area), emoji: area.emoji }),
          look: { kind: 'area', color: areaColor(area), emoji: area.emoji, save: (look) => db.updateArea(uid, area.id, { title: area.title, ...look }) },
        }
      }
    }

    const builtIn = (item: BuiltIn) => <BuiltInIcon list={item} size={34} />

    switch (view) {
      case 'inbox':
        return { title: 'Inbox', icon: builtIn('inbox'), sections: single(selectInbox(tasks)), emptyText: 'Inbox zero.', defaults: {} }

      case 'calendar': {
        return {
          title: 'Calendar',
          icon: <BuiltInIcon list="calendar" size={24} />,
          pinned: ({ start, end, compact }) => (
            <MonthCalendar
              colorOf={library.colorOf}
              compact={compact}
              end={end}
              deadlinesByDate={deadlinesByDate}
              notesByDate={notesOnDay}
              onSelect={(key) => selectDayRef.current(key)}
              selected={day}
              start={start}
              tasksByDate={tasksByDate}
              today={today}
            />
          ),
          sections: agenda,
          context: listName,
          showStar: false,
          showDate: false,
          defaults: { when: day },
        }
      }

      case 'anytime': {
        const byList = selectAnytime(tasks, todayKey)
        return {
          title: 'Anytime',
          icon: builtIn('anytime'),
          emptyText: 'Nothing here. To-dos in your projects and areas show up here.',
          defaults: {},
          sections: groupByList([...byList.values()].flat()),
        }
      }

      case 'someday':
        return {
          title: 'Someday',
          icon: builtIn('someday'),
          sections: groupByList(selectSomeday(tasks)),
          emptyText: 'Nothing parked for later.',
          defaults: { when: SOMEDAY },
        }

      case 'logbook':
        return {
          title: 'Logbook',
          icon: builtIn('logbook'),
          sections: single(selectLogbook(tasks)),
          emptyText: library.completedProjects.length ? undefined : 'Completed to-dos will appear here.',
          context: (task) =>
            [task.completedAt ? formatRelative(task.completedAt.slice(0, 10), today) : undefined, listName(task)]
              .filter(Boolean)
              .join(' · '),
          showStar: false,
          projects: library.completedProjects,
        }

      case 'trash':
        return {
          title: 'Trash',
          icon: builtIn('trash'),
          sections: single(selectTrash(tasks)),
          emptyText: 'The Trash is empty.',
          context: listName,
          showStar: false,
        }

      default:
        return {
          title: 'Today',
          subtitle: formatLong(today),
          icon: builtIn('today'),
          sections: groupByList(selectToday(tasks, todayKey)),
          notes: notesOnDay.get(todayKey),
          emptyText: notesOnDay.has(todayKey) ? undefined : 'Nothing for today.',
          context: (task) => todayContext(task, today, todayKey),
          showStar: false,
          defaults: { when: todayKey },
        }
    }
  }, [
    uid,
    view,
    tasks,
    projects,
    projectById,
    areaById,
    headingsOf,
    library.completedProjects,
    library.colorOf,
    notesOnDay,
    listName,
    listOrder,
    today,
    todayKey,
    day,
    agenda,
    tasksByDate,
    deadlinesByDate,
  ])

  // the list's finished to-dos, shown at the end on request, as in Things
  const logged = useMemo(() => selectCompleted(tasks, view, todayKey), [tasks, view, todayKey])

  // ─── Actions ─────────────────────────────────────────────

  const toggle = useCallback(
    (task: Task) => {
      if (task.id === NEW_ROW) return
      // in the Trash the checkbox brings a task back instead
      if (task.deletedAt) {
        const listExists = task.projectId ? projectById.has(task.projectId) : task.areaId ? areaById.has(task.areaId) : true
        return db.restoreTask(uid, task, listExists)
      }
      return db.toggleTask(uid, task, today)
    },
    [uid, today, projectById, areaById],
  )

  const open = useCallback(
    (task: Task) => {
      if (task.deletedAt || task.id === NEW_ROW) return
      smoothly()
      // with a to-do open, a tap on another one just closes it, as in Things
      if (editing) return editor.current?.commit()
      setEditing({ taskId: task.id, defaults: {}, key: Date.now() })
    },
    [editing],
  )

  const onWhen = useCallback((task: Task) => setOverlay({ kind: 'when', tasks: [task] }), [])

  const toggleSelected = useCallback((task: Task) => {
    smoothly()
    editor.current?.commit()
    setEditing(null)
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(task.id)) next.delete(task.id)
      else next.add(task.id)
      return next
    })
  }, [])

  const selecting = selected.size > 0
  const selectedTasks = useMemo(() => tasks.filter((task) => selected.has(task.id)), [tasks, selected])
  const endSelection = () => {
    smoothly()
    setSelected(new Set())
  }

  /** Saves one change to some to-dos straight from a sheet */
  const change = (items: Task[], changes: Partial<TaskDraft> | ((task: Task) => Partial<TaskDraft>)) =>
    items.forEach((task) =>
      db.updateTask(uid, task.id, { ...draftOf(task), ...(typeof changes === 'function' ? changes(task) : changes) }),
    )

  /** A to-do becomes a project of the same name, its steps its first to-dos, as in Things */
  const convertToProject = (task: Task) => {
    const areaId = task.areaId ?? (task.projectId ? projectById.get(task.projectId)?.areaId : undefined)
    const color = nextColor([...projects.map((item) => item.color), ...library.areas.map(areaColor)])
    const projectId = db.addProject(uid, { title: task.title, notes: task.notes, color, areaId })
    ;(task.checklist ?? []).forEach((step, index) =>
      db.addTask(uid, { title: step.title, projectId }, Date.now() + index),
    )
    db.trashTask(uid, task.id)
    onNavigate(`project:${projectId}`)
  }

  const moreActions = (): SheetAction[][] => {
    const items = selectedTasks
    const done = () => endSelection()
    return [
      [
        ...(items.some((task) => !task.completed)
          ? [
              {
                label: 'Mark as Completed',
                icon: 'check-square' as const,
                onPress: () => {
                  items.filter((task) => !task.completed).forEach((task) => db.toggleTask(uid, task, today))
                  done()
                },
              },
            ]
          : []),
        { label: 'Set Deadline', icon: 'flag', onPress: () => setOverlay({ kind: 'deadline', tasks: items }) },
        { label: 'Repeat…', icon: 'repeat', onPress: () => setOverlay({ kind: 'repeat', tasks: items }) },
      ],
      [
        {
          label: 'Duplicate',
          icon: 'duplicate',
          onPress: () => {
            // the copy lands just after the original
            items.forEach((task) => db.addTask(uid, draftOf(task), task.order + 0.5))
            done()
          },
        },
        ...(items.length === 1
          ? [
              {
                label: 'Convert to Project',
                icon: 'project' as const,
                onPress: () => {
                  convertToProject(items[0])
                  done()
                },
              },
            ]
          : []),
      ],
      [
        {
          label: 'Share',
          icon: 'share',
          onPress: () => Share.share({ message: shareText(items) }),
        },
      ],
    ]
  }

  const commit = (draft: TaskDraft | null) => {
    drag.current.keyboard?.remove()
    if (draft && editing?.taskId) db.updateTask(uid, editing.taskId, draft)
    else if (draft) db.addTask(uid, draft, editing?.at?.order)
    // saved where it was dropped: it keeps its place while the database hands it back
    if (draft && editing?.at) setLanding({ at: editing.at, task: { ...draft, id: NEW_ROW, order: editing.at.order, completed: false } })
    smoothly()
    setEditing(null)
  }

  /** Closes the open to-do without saving what's typed: it's been deleted, or turned into something else */
  const closeEditor = () => {
    editor.current?.discard()
    smoothly()
    setEditing(null)
  }

  /**
   * The … under an open to-do: the same actions as for a selection, on what's
   * typed so far. Deadline and Repeat open the card's own sheets.
   */
  const taskMoreActions = (): SheetAction[][] => {
    const task = editing?.taskId ? tasks.find((item) => item.id === editing.taskId) : undefined
    // what's in the card right now, over the stored to-do
    const current = (): Task | undefined => (task ? { ...task, ...editor.current?.draft() } : undefined)
    return [
      [
        ...(task && !task.completed
          ? [
              {
                label: 'Mark as Completed',
                icon: 'check-square' as const,
                onPress: () => {
                  const done = current()!
                  editor.current?.commit()
                  db.toggleTask(uid, done, today)
                },
              },
            ]
          : []),
        { label: 'Set Deadline', icon: 'flag', onPress: () => editor.current?.open('deadline') },
        { label: 'Repeat…', icon: 'repeat', onPress: () => editor.current?.open('repeat') },
      ],
      task
        ? [
            {
              label: 'Duplicate',
              icon: 'duplicate',
              onPress: () => {
                const copy = current()!
                editor.current?.commit()
                db.addTask(uid, draftOf(copy), copy.order + 0.5)
              },
            },
            {
              label: 'Convert to Project',
              icon: 'project',
              onPress: () => {
                const item = current()!
                closeEditor()
                convertToProject(item)
              },
            },
          ]
        : [],
      [
        {
          label: 'Share',
          icon: 'share',
          onPress: () => {
            const draft = editor.current?.draft()
            if (draft) Share.share({ message: shareText([draft]) })
          },
        },
      ],
    ]
  }

  const menu = (): SheetAction[] => {
    if (view.startsWith('project:')) {
      const id = view.slice(8)
      return [
        { label: 'New Heading', icon: 'heading', onPress: () => setFocusHeading(db.addHeading(uid, id, NEW_HEADING)) },
        { label: 'Icon & Colour', icon: 'smile', onPress: () => setOverlay({ kind: 'look' }) },
        {
          label: 'Complete Project',
          icon: 'check',
          onPress: () => {
            db.setProjectCompleted(uid, id, true)
            onBack()
          },
        },
        {
          label: 'Delete Project',
          icon: 'trash',
          destructive: true,
          onPress: () => {
            const project = projectById.get(id)
            // its to-dos go to the Trash, as in Things
            if (project) db.deleteProject(uid, project, library.headings, tasks)
            onBack()
          },
        },
      ]
    }
    if (view.startsWith('area:')) {
      const area = areaById.get(view.slice(5))
      if (!area) return []
      return [
        { label: 'New Project', icon: 'plus', onPress: () => createList(uid, library, 'project', area.id) },
        { label: 'Icon & Colour', icon: 'smile', onPress: () => setOverlay({ kind: 'look' }) },
        {
          label: 'Delete Area',
          icon: 'trash',
          destructive: true,
          onPress: () => {
            // its projects and to-dos stay, just no longer in an area
            db.deleteArea(uid, area, projects, tasks)
            onBack()
          },
        },
      ]
    }
    if (view === 'trash' && page.sections[0].data.length) {
      return [{ label: 'Empty Trash', icon: 'trash', destructive: true, onPress: () => db.emptyTrash(uid, tasks) }]
    }
    return []
  }
  const actions = menu()

  // ─── Layout ──────────────────────────────────────────────

  const editingTask = editing?.taskId ? tasks.find((task) => task.id === editing.taskId) : undefined
  const sections = useMemo(() => {
    const withLogged = showLogged && logged.length ? [...page.sections, { key: 'logged', data: logged }] : page.sections
    // the to-do being placed takes its row where it was dropped, opening its section if that isn't there yet
    const standIn = editing?.at
      ? { at: editing.at, task: { id: NEW_ROW, title: '', order: editing.at.order, completed: false } as Task }
      : landing
    const placed: Section[] = !standIn
      ? withLogged
      : withLogged.some((section) => section.key === standIn.at.sectionKey)
        ? withLogged.map((section) =>
            section.key === standIn.at.sectionKey
              ? { ...section, data: [...section.data.slice(0, standIn.at.index), standIn.task, ...section.data.slice(standIn.at.index)] }
              : section,
          )
        : [{ key: standIn.at.sectionKey, data: [standIn.task] }, ...withLogged]
    const empty = placed.every((section) => section.data.length === 0) && view !== 'calendar'
    // headings in an empty project still show, so it's clear where to-dos will go; so does the agenda's day
    return empty && !placed.some((section) => section.variant === 'heading' || section.variant === 'calendar') ? [] : placed
  }, [page.sections, logged, showLogged, view, editing, landing])

  /** Where a to-do dropped in this slot belongs, and its place in that section's order */
  const placeFor = (slot: DropSlot): { defaults: TaskDefaults; order: number } => {
    const section = sections.find((item) => item.key === slot.sectionKey)
    const data = section?.data ?? []
    const before: Task | undefined = data[slot.index - 1]
    const after: Task | undefined = data[slot.index]
    const defaults: TaskDefaults = { ...page.defaults }
    if (section?.variant === 'heading') defaults.headingId = section.key
    if (section?.variant === 'list' && section.target?.startsWith('project:')) defaults.projectId = section.target.slice(8)
    if (section?.variant === 'list' && section.target?.startsWith('area:')) defaults.areaId = section.target.slice(5)
    if (section?.variant === 'day' || section?.variant === 'calendar') defaults.when = section.key.split(':')[0]
    return { defaults, order: orderBetween(before?.order, after?.order) }
  }

  /** Finds the slot under the +, and opens the gap there */
  const followFinger = () => {
    const { fingerY, home, slot: was, carrying } = drag.current
    const places =
      carrying?.kind === 'heading'
        ? headingSlots(sections, carrying.cells)
        : dropSlots(sections, carrying?.cells ?? shift.cells.current, scrolled.current.header, {
            emptyKey: page.sections[0]?.key ?? 'loose',
            // to-dos in no list only belong at the top of these two
            looseKey: view === 'today' || view === 'someday' ? 'loose' : undefined,
            skip: ['logged', ...sections.filter(isDueSection).map((section) => section.key)],
          })
    // carrying a row, the list has closed up over its old place: the slot just under it is the same place
    const slots = carrying
      ? places
          .filter((place) => place.cell !== carrying.end + 1)
          .map((place) => (place.cell > carrying.end ? { ...place, y: place.y - carrying.size } : place))
      : places
    const contentY = carrying
      ? carrying.top + fingerY - carrying.finger + scrolled.current.y - carrying.scroll + GAP / 2
      : fingerY - scrolled.current.top + scrolled.current.y
    const slot = home ? null : nearestSlot(slots, contentY, was, carrying?.size)
    if (slot?.cell === was?.cell && slot?.sectionKey === was?.sectionKey) return
    drag.current.slot = slot
    if (carrying) {
      if (!slot) return
      setCarried((now) => now && { ...now, at: slot.cell, pastEnd: slot.sectionKey === '' })
      // a heading's gap is as tall as all it carries: a one-row ghost would only look lost in there
      if (carrying.kind === 'task') moveGhost(shift, slot.y, carrying.size)
      Haptics.selectionAsync()
    } else if (slot) {
      shift.gapAt.set(slot.cell)
      moveGhost(shift, slot.y)
      Haptics.selectionAsync()
    } else {
      shift.gapAt.set(-1)
      hideGhost(shift)
    }
  }

  const startScrollingAtEdges = () => {
    listBox.current?.measureInWindow((_x, top) => {
      scrolled.current.top = top
    })
    // near the edges the list scrolls under the +
    drag.current.timer = setInterval(() => {
      const { fingerY, home, armed } = drag.current
      const { top, viewport, content, y } = scrolled.current
      if (home) return
      const towardsTop = top + EDGE - fingerY
      // the + starts down at the bottom edge: that only counts once it's been up the list
      const towardsBottom = armed ? fingerY - (top + viewport - EDGE) : 0
      const speed = towardsTop > 0 ? -Math.min(1, towardsTop / EDGE) * EDGE_SPEED : towardsBottom > 0 ? Math.min(1, towardsBottom / EDGE) * EDGE_SPEED : 0
      if (!speed) return
      const next = Math.min(Math.max(0, y + speed), Math.max(0, content - viewport))
      if (next === y) return
      scrolled.current.y = next
      list.current?.getScrollResponder()?.scrollTo({ y: next, animated: false })
      followFinger()
    }, 16)
  }

  const onPlusLift = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    onDragging?.(true)
    Object.assign(drag.current, { active: true, fingerY: 0, home: true, armed: false, slot: null, carrying: undefined })
    startScrollingAtEdges()
  }

  const onPlusMove = (fingerY: number, distance: number) => {
    drag.current.fingerY = fingerY
    drag.current.home = distance < HOME_RADIUS
    if (fingerY < scrolled.current.top + scrolled.current.viewport - EDGE * 1.5) drag.current.armed = true
    followFinger()
  }

  const onPlusDrop = (finished: boolean) => {
    clearInterval(drag.current.timer)
    onDragging?.(false)
    const { slot } = drag.current
    drag.current.active = false
    drag.current.slot = null
    shift.gapAt.set(-1)
    hideGhost(shift)
    if (!finished || !slot || !page.defaults) return false

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    const { defaults, order } = placeFor(slot)
    smoothly()
    setEditing({ defaults, at: { sectionKey: slot.sectionKey, index: slot.index, order }, key: Date.now() })

    // low on the screen, the keyboard would cover the new to-do: bring it up as the keyboard comes
    const { y, top } = scrolled.current
    if (slot.y - y + top > height * 0.4) {
      drag.current.keyboard?.remove()
      drag.current.keyboard = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => {
        drag.current.keyboard?.remove()
        requestAnimationFrame(() => list.current?.getScrollResponder()?.scrollTo({ y: Math.max(0, slot.y - 96), animated: true }))
      })
    }
    return true
  }

  // ─── Carrying a held row ─────────────────────────────────

  const onRowLift = (kind: CarriedKind, id: string, y: number) => {
    // the cells it occupies: a row's own, or a heading's with everything under it
    let base = 0
    let found: { sectionKey: string; index: number; from: number; end: number; rows: Task[]; heading?: string } | null = null
    for (const section of sections) {
      if (kind === 'heading' && section.key === id) {
        found = { sectionKey: id, index: 0, from: base, end: base + section.data.length + 1, rows: section.data, heading: section.title ?? '' }
      }
      const at = kind === 'task' ? section.data.findIndex((task) => task.id === id) : -1
      if (at >= 0) found = { sectionKey: section.key, index: at, from: base + 1 + at, end: base + 1 + at, rows: [section.data[at]] }
      if (found) break
      base += section.data.length + 2
    }
    if (!found) return
    const cells = new Map(shift.cells.current)
    const top = cells.get(found.from)
    const bottom = cells.get(found.end)
    if (!top || !bottom) return

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    onDragging?.(true)
    const size = bottom.y + bottom.height - top.y
    const scroll = scrolled.current.y
    Object.assign(drag.current, {
      active: true,
      fingerY: y,
      home: false,
      armed: true,
      // it starts in its own place, so nothing moves until the finger does
      slot: { sectionKey: found.sectionKey, index: found.index, cell: found.from, y: top.y },
      carrying: { kind, id, sectionKey: found.sectionKey, from: found.from, end: found.end, size, cells, top: top.y, finger: y, scroll },
    })
    shift.floatY.set(y)
    shift.floatStart.set(y)
    shift.floatBase.set(top.y - scroll)
    shift.floatLift.set(withTiming(1, { duration: 120 }))
    setHolding(true)
    setCarried({ from: found.from, end: found.end, at: found.from, size, pastEnd: false, rows: found.rows, heading: found.heading })
    if (kind === 'task') moveGhost(shift, top.y, size)
    startScrollingAtEdges()
  }

  const onRowMove = (y: number) => {
    drag.current.fingerY = y
    followFinger()
  }

  /** Saves a carried to-do in its slot, in one write so the list only ever sees it in its new place */
  const placeTask = (id: string, slot: DropSlot, sectionKey: string) => {
    const task = tasks.find((item) => item.id === id)
    if (!task) return undefined
    const { defaults, order } = placeFor(slot)
    if (slot.sectionKey === sectionKey) {
      db.moveTask(uid, id, { order })
    } else {
      // the Calendar sorts by day, so crossing there changes the day and never the list
      const keepList = view === 'calendar'
      db.updateTask(
        uid,
        id,
        {
          ...draftOf(task),
          ...(keepList ? {} : { projectId: defaults.projectId, areaId: defaults.areaId, headingId: defaults.headingId }),
          when: defaults.when ?? task.when,
        },
        order,
      )
    }
    return { kind: 'task' as const, id, order }
  }

  /** Saves a carried heading before the heading in its slot (or after the last) */
  const placeHeading = (id: string, slot: DropSlot) => {
    const others = sections.filter((section) => section.variant === 'heading' && section.key !== id)
    const headings = headingsOf(view.slice(8))
    const orderOf = (key?: string) => headings.find((heading) => heading.id === key)?.order
    const at = slot.sectionKey ? others.findIndex((section) => section.key === slot.sectionKey) : others.length
    const order = orderBetween(orderOf(others[at - 1]?.key), orderOf(others[at]?.key))
    db.moveHeading(uid, id, order)
    return { kind: 'heading' as const, id, order }
  }

  const onRowDrop = (finished: boolean) => {
    clearInterval(drag.current.timer)
    onDragging?.(false)
    const { slot, carrying } = drag.current
    drag.current.active = false
    drag.current.slot = null
    drag.current.carrying = undefined
    hideGhost(shift)
    setHolding(false)
    if (!carrying) return

    // the float lies down in the gap first: only then does the list change, under it
    const moved = finished && slot && slot.cell !== carrying.from
    const landing = moved ? slot.y : carrying.top
    shift.floatY.set(withTiming(landing - scrolled.current.y - (carrying.top - carrying.scroll) + carrying.finger, LANDED))
    shift.floatLift.set(withTiming(0, LANDED))
    if (moved) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      drag.current.saving = () => (carrying.kind === 'task' ? placeTask(carrying.id, slot, carrying.sectionKey) : placeHeading(carrying.id, slot))
    } else {
      // back where it came from: the list closes the gap as it flies home
      setCarried((now) => now && { ...now, at: carrying.from, pastEnd: false })
    }
    drag.current.settling = setTimeout(() => {
      const awaited = drag.current.saving?.()
      drag.current.saving = undefined
      if (!awaited) return setCarried(null)
      setCarried((now) => now && { ...now, awaited })
      // if the save never comes back, the list stays as it was
      drag.current.settling = setTimeout(() => setCarried(null), SAVE_WAIT)
    }, LANDING + 10)
  }

  // the rows hold on to these for good; they reach the latest handlers
  const carryHandlers = useRef({ onRowLift, onRowMove, onRowDrop })
  useEffect(() => {
    carryHandlers.current = { onRowLift, onRowMove, onRowDrop }
  })
  const [carry] = useState<RowCarry>(() => ({
    lift: (kind, id, y) => carryHandlers.current.onRowLift(kind, id, y),
    move: (y) => carryHandlers.current.onRowMove(y),
    drop: (finished) => carryHandlers.current.onRowDrop(finished),
  }))
  const canCarry = page.defaults && !editing && !selecting ? carry : undefined

  // leaving mid-drag doesn't leave the scrolling running
  useEffect(() => {
    const running = drag.current
    return () => {
      clearInterval(running.timer)
      clearTimeout(running.settling)
      // leaving as it lands doesn't lose where it was put
      running.saving?.()
      running.keyboard?.remove()
    }
  }, [])

  const editorFor = (task?: Task) => (
    <TaskEditor
      defaults={editing!.defaults}
      key={editing!.key}
      library={library}
      onCommit={commit}
      ref={editor}
      task={task}
      today={today}
    />
  )

  const headingMenu = (section: Section) =>
    setOverlay({
      kind: 'menu',
      title: section.title ?? 'Heading',
      actions: [
        { label: 'Rename', icon: 'heading', onPress: () => setFocusHeading(section.key) },
        {
          label: 'Delete Heading',
          icon: 'trash',
          destructive: true,
          onPress: () => {
            const heading = headingsOf(view.slice(8)).find((item) => item.id === section.key)
            if (heading) db.deleteHeading(uid, heading, tasks)
          },
        },
      ],
    })

  // ─── The Calendar and its agenda, following each other ──

  const jumping = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const agendaMoved = useRef(false)
  const latestSections = useRef(sections)
  useEffect(() => {
    latestSections.current = sections
  })

  /** Brings a day to the top of the agenda, once it has been drawn (it may have only just been added) */
  const scrollToDay = (key: string, animated = true) => {
    clearTimeout(jumping.current)
    jumping.current = setTimeout(() => {
      jumping.current = undefined
    }, AGENDA_JUMP_MS)
    let frames = 0
    const attempt = () => {
      frames += 1
      let base = 0
      for (const section of latestSections.current) {
        if (section.key === key) break
        base += section.data.length + 2
      }
      const found = latestSections.current.some((section) => section.key === key)
      const box = found ? shift.cells.current.get(base) : undefined
      // two frames for a day just added to be laid out, and for those below to have moved
      if ((!box || frames < 3) && frames < 30) return requestAnimationFrame(attempt)
      if (box) list.current?.getScrollResponder()?.scrollTo({ y: box.y, animated })
      return undefined
    }
    requestAnimationFrame(attempt)
  }

  const selectDay = (key: string) => {
    agendaMoved.current = true
    setDay(key)
    setEmptyDay(tasksByDate.has(key) || deadlinesByDate.has(key) || notesOnDay.has(key) ? null : key)
    scrollToDay(key)
  }
  useEffect(() => {
    selectDayRef.current = selectDay
  })

  /** The day at the top of the agenda as it's scrolled is the chosen one, and the calendar follows it */
  const followAgenda = (y: number) => {
    if (jumping.current !== undefined || drag.current.active) return
    let base = 0
    let top: string | undefined
    for (const section of sections) {
      const box = shift.cells.current.get(base)
      if (box && box.y <= y + 8) top = section.key.split(':')[0]
      base += section.data.length + 2
    }
    if (top && top !== day) setDay(top)
  }

  const newTask = () => {
    if (!page.defaults) return
    smoothly()
    editor.current?.commit()
    if (view === 'calendar') {
      // it opens at the end of the chosen day, as there's no end to the agenda
      const data = sections.find((section) => section.key === day)?.data ?? []
      if (!sections.some((section) => section.key === day)) setEmptyDay(day)
      setEditing({
        defaults: page.defaults,
        at: { sectionKey: day, index: data.length, order: orderBetween(data.at(-1)?.order) },
        key: Date.now(),
      })
      scrollToDay(day)
      return
    }
    setEditing({ defaults: page.defaults, key: Date.now() })
    // the new to-do opens at the end of the list
    requestAnimationFrame(() => list.current?.getScrollResponder()?.scrollToEnd({ animated: true }))
  }

  // it opens on today, with what's before it above; until the person moves it, it stays there as
  // the days arrive from the database and push today down
  useEffect(() => {
    if (view === 'calendar' && !agendaMoved.current) scrollToDay(todayKey, false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, agenda])

  const barStart = (
    <>
      <RoundButton label="Lists" onPress={onBack}>
        <Icon color={colors.text} name="chevron-left" size={24} strokeWidth={2.4} />
      </RoundButton>
      {notes && (
        <RoundButton label="Notes" onPress={notes.onShow}>
          <Icon color={colors.text} name="notes" size={22} strokeWidth={2} />
        </RoundButton>
      )}
    </>
  )
  const barEnd = editing ? (
    <PillButton label="Done" onPress={() => editor.current?.commit()} />
  ) : selecting ? (
    <PillButton label="Done" onPress={endSelection} />
  ) : actions.length ? (
    <RoundButton label="More" onPress={() => setOverlay({ kind: 'menu', title: page.title, actions })}>
      <DotsIcon color={colors.text} size={22} />
    </RoundButton>
  ) : null

  return (
    <View style={[styles.screen, { paddingTop: page.pinned ? 0 : insets.top }]}>
      {page.pinned ? (
        page.pinned({ start: barStart, end: barEnd, compact: Boolean(editing) })
      ) : (
        <View style={styles.bar}>
          <View style={styles.barStart}>{barStart}</View>
          {barEnd}
        </View>
      )}

      <ShiftProvider rowGap={carried} shift={shift}>
        <View collapsable={false} ref={listBox} style={styles.listBox}>
          <SectionList
            CellRendererComponent={ListCell}
            ListEmptyComponent={
              page.emptyText && !editing ? (
                <Shifted position={0}>
                  <Text style={styles.empty}>{page.emptyText}</Text>
                </Shifted>
              ) : undefined
            }
            ListFooterComponent={
              <Shifted>
                {editing && !editing.taskId && !editing.at && editorFor()}
                {page.projects?.length ? (
                  <View style={styles.projects}>
                    {page.projects.map((project) => (
                      <Pressable
                        key={project.id}
                        onPress={() => onNavigate(`project:${project.id}`)}
                        role="button"
                        style={({ pressed }) => [styles.projectRow, pressed && styles.pressed]}
                      >
                        <ListIcon
                          color={tint(project.color)}
                          emoji={project.emoji}
                          kind="project"
                          progress={project.completedAt ? 1 : progressOf(tasks, project.id)}
                          size={24}
                        />
                        <Text numberOfLines={1} style={[styles.projectTitle, project.completedAt && styles.projectDone]}>
                          {project.title}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                {logged.length > 0 && (
                  <Pressable
                    accessibilityState={{ expanded: showLogged }}
                    onPress={() => {
                      smoothly()
                      setShowLogged(!showLogged)
                    }}
                    role="button"
                    style={({ pressed }) => [styles.logged, pressed && styles.pressed]}
                  >
                    <Icon color={colors.muted} name={showLogged ? 'chevron-down' : 'chevron-right'} size={18} strokeWidth={2.2} />
                    <Text style={styles.loggedText}>{showLogged ? 'Hide completed' : `Show ${logged.length} completed`}</Text>
                  </Pressable>
                )}
              </Shifted>
            }
            ListHeaderComponent={
              <View
                onLayout={(event) => {
                  scrolled.current.header = event.nativeEvent.layout.height
                }}
              >
                <DropGhost />
                {/* with a pinned panel, the name is up in the bar already */}
                {page.pinned ? null : (
                  <View style={styles.header}>
                    <View style={styles.titleRow}>
                      {page.look ? (
                        <Pressable
                          accessibilityLabel="Change icon and colour"
                          hitSlop={8}
                          onPress={() => setOverlay({ kind: 'look' })}
                          role="button"
                          style={({ pressed }) => pressed && styles.pressed}
                        >
                          {page.icon}
                        </Pressable>
                      ) : (
                        page.icon
                      )}
                      {page.rename ? (
                        <InlineTitle
                          autoFocus={unnamed}
                          label="List name"
                          onCommit={(title) => page.rename?.(title)}
                          startEmpty={unnamed}
                          style={styles.title}
                          value={page.title}
                          wraps
                        />
                      ) : (
                        <Text numberOfLines={2} role="heading" style={styles.title}>
                          {page.title}
                        </Text>
                      )}
                    </View>
                    {page.subtitle ? <Text style={styles.subtitle}>{page.subtitle}</Text> : null}
                    {page.notes ? (
                      <View style={styles.pageNotes}>
                        <DatedNotes library={library} notes={page.notes} onOpen={onOpenNote} today={today} />
                      </View>
                    ) : null}
                  </View>
                )}
              </View>
            }
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={[styles.content, page.pinned ? { paddingBottom: height * 0.75 } : null]}
            initialNumToRender={page.pinned ? AGENDA_CELLS : undefined}
            keyExtractor={(task) => task.id}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={(_width, contentHeight) => {
              scrolled.current.content = contentHeight
            }}
            onLayout={(event) => {
              scrolled.current.viewport = event.nativeEvent.layout.height
            }}
            onScroll={(event) => {
              // while the + is dragged it's the + that scrolls the list, and it knows where it put it
              if (!drag.current.active) scrolled.current.y = event.nativeEvent.contentOffset.y
              if (view === 'calendar') followAgenda(event.nativeEvent.contentOffset.y)
            }}
            onScrollBeginDrag={() => {
              agendaMoved.current = true
            }}
            onScrollEndDrag={(event) => {
              if (event.nativeEvent.contentOffset.y < -PULL_TO_FIND && !editing) setOverlay({ kind: 'find' })
            }}
            ref={list}
            renderItem={({ item, section }) =>
              item.id === NEW_ROW && editing?.at ? (
                editorFor()
              ) : editing?.taskId === item.id ? (
                editorFor(editingTask ?? item)
              ) : (
                <TaskRow
                  context={page.context?.(item)}
                  onOpen={selecting ? toggleSelected : open}
                  onSelect={toggleSelected}
                  onToggle={toggle}
                  onTouching={onDragging}
                  onWhen={onWhen}
                  carry={section.key === 'logged' || isDueSection(section) ? undefined : canCarry}
                  selected={selected.has(item.id)}
                  dateAlways={view === 'calendar'}
                  showDate={view === 'calendar' ? section.variant === 'calendar' && !isDueSection(section) : page.showDate}
                  showStar={page.showStar}
                  task={item}
                  todayKey={todayKey}
                />
              )
            }
            renderSectionFooter={({ section }) =>
              section.key === emptyDay && section.variant === 'calendar' && !section.blank && !editing ? (
                <Text style={styles.empty}>Nothing planned.</Text>
              ) : null
            }
            renderSectionHeader={({ section }) => {
              if (section.variant === 'heading') {
                return (
                  <HeadingHeader carry={canCarry} id={section.key}>
                    <InlineTitle
                      autoFocus={focusHeading === section.key}
                      key={`${section.key}:${focusHeading === section.key}`}
                      label="Heading title"
                      onCommit={(title) => db.renameHeading(uid, section.key, title)}
                      startEmpty={focusHeading === section.key && section.title === NEW_HEADING}
                      style={[styles.headingTitle, { color: page.accent ?? colors.text }]}
                      value={section.title ?? ''}
                    />
                    <Pressable accessibilityLabel={`${section.title} options`} hitSlop={10} onPress={() => headingMenu(section)} role="button">
                      <DotsIcon color={page.accent ?? colors.muted} size={20} />
                    </Pressable>
                  </HeadingHeader>
                )
              }
              if (section.variant === 'list') {
                return (
                  <Pressable
                    onPress={() => section.target && onNavigate(section.target)}
                    role="button"
                    style={({ pressed }) => [styles.sectionHeader, styles.listHeader, pressed && styles.pressed]}
                  >
                    {section.badge}
                    <Text numberOfLines={1} style={styles.listTitle}>
                      {section.title}
                    </Text>
                    <Icon color={colors.faint} name="chevron-right" size={16} strokeWidth={2.2} />
                  </Pressable>
                )
              }
              if (section.variant === 'calendar') {
                return (
                  <>
                    {section.checkpoint ? <MonthHeading quiet={section.quiet} range={section.range} title={section.checkpoint} /> : null}
                    {section.badge ? (
                      <View style={[styles.agendaHeader, section.checkpoint ? styles.agendaHeaderFirst : null]}>
                        {section.badge}
                        {section.title ? <Text style={styles.agendaDate}>{section.title}</Text> : null}
                      </View>
                    ) : null}
                    {section.notes ? <DatedNotes library={library} notes={section.notes} onOpen={onOpenNote} showDate today={today} /> : null}
                  </>
                )
              }
              if (!section.title) return section.key === 'logged' ? <View style={styles.loggedGap} /> : null
              return (
                <>
                  {section.variant === 'day' ? (
                    <DayHeading number={section.badge} quiet={section.quiet} title={section.title} />
                  ) : (
                    <View style={styles.sectionHeader}>
                      {section.badge}
                      <Text style={styles.sectionTitle}>{section.title}</Text>
                    </View>
                  )}
                  {section.notes ? (
                    <DatedNotes library={library} notes={section.notes} onOpen={onOpenNote} today={today} />
                  ) : null}
                </>
              )
            }}
            scrollEnabled={!holding}
            windowSize={page.pinned ? 101 : undefined}
            scrollEventThrottle={16}
            sections={sections}
            stickySectionHeadersEnabled={false}
          />
          {carried && (
            <CarriedRow>
              {carried.heading !== undefined && (
                <View style={styles.sectionHeader}>
                  <Text numberOfLines={1} style={[styles.headingTitle, { color: page.accent ?? colors.text }]}>
                    {carried.heading}
                  </Text>
                  <DotsIcon color={page.accent ?? colors.muted} size={20} />
                </View>
              )}
              {carried.rows.map((task) => (
                <TaskRow
                  context={page.context?.(task)}
                  key={task.id}
                  lifted={shift.floatLift}
                  onToggle={noop}
                  dateAlways={view === 'calendar'}
                  showDate={page.showDate || view === 'calendar'}
                  showStar={page.showStar}
                  task={task}
                  todayKey={todayKey}
                />
              ))}
            </CarriedRow>
          )}
        </View>
      </ShiftProvider>

      {selecting && (
        <ActionBar
          actions={[
            { icon: 'calendar', label: 'When', onPress: () => setOverlay({ kind: 'when', tasks: selectedTasks }) },
            { icon: 'move', label: 'Move', onPress: () => setOverlay({ kind: 'move', tasks: selectedTasks }) },
            {
              icon: 'trash',
              label: 'Delete',
              onPress: () => {
                selectedTasks.forEach((task) => db.trashTask(uid, task.id))
                endSelection()
              },
            },
          ]}
          onMore={() => setOverlay({ kind: 'popover', groups: moreActions() })}
        />
      )}

      {editing && (
        <ActionBar
          actions={[
            { icon: 'move', label: 'Move', onPress: () => editor.current?.open('move') },
            {
              icon: 'trash',
              label: editing.taskId ? 'Delete' : 'Discard',
              iconOnly: true,
              onPress: () => {
                if (editing.taskId) db.trashTask(uid, editing.taskId)
                closeEditor()
              },
            },
          ]}
          compact
          onMore={() =>
            setOverlay({ kind: 'popover', groups: taskMoreActions(), right: Math.max(20, (width - COMPACT_WIDTH) / 2) })
          }
        />
      )}

      {page.defaults && (
        <MagicPlus onDrop={onPlusDrop} onLift={onPlusLift} onMove={onPlusMove} onTap={newTask} visible={!editing && !selecting} />
      )}

      {overlay?.kind === 'when' && (
        <WhenSheet
          allowSomeday
          onClose={() => setOverlay(null)}
          onPick={(when, time) => {
            change(overlay.tasks, when === undefined || when === SOMEDAY ? { when, time: undefined, repeat: undefined } : { when, time })
            setOverlay(null)
            endSelection()
          }}
          time={overlay.tasks.length === 1 ? overlay.tasks[0].time : undefined}
          title="When?"
          today={today}
          value={overlay.tasks.length === 1 ? overlay.tasks[0].when : undefined}
        />
      )}
      {overlay?.kind === 'deadline' && (
        <WhenSheet
          allowSomeday={false}
          onClose={() => setOverlay(null)}
          onPick={(deadline) => {
            change(overlay.tasks, { deadline })
            setOverlay(null)
            endSelection()
          }}
          title="Deadline"
          today={today}
          value={overlay.tasks.length === 1 ? overlay.tasks[0].deadline : undefined}
        />
      )}
      {overlay?.kind === 'repeat' && (
        <RepeatSheet
          onClose={() => setOverlay(null)}
          onPick={(repeat) => {
            // repeating needs a day to count from: today, for any without one
            change(overlay.tasks, (task) => ({ repeat, when: repeat && !isDate(task.when) ? todayKey : task.when }))
            setOverlay(null)
            endSelection()
          }}
          value={overlay.tasks[0]?.repeat}
        />
      )}
      {overlay?.kind === 'move' && (
        <MoveSheet
          library={library}
          onClose={() => setOverlay(null)}
          onPick={(value) => {
            change(overlay.tasks, { projectId: value.projectId, areaId: value.areaId, headingId: undefined })
            setOverlay(null)
            endSelection()
          }}
          value={
            overlay.tasks.length === 1 ? { projectId: overlay.tasks[0].projectId, areaId: overlay.tasks[0].areaId } : { projectId: '' }
          }
        />
      )}
      {overlay?.kind === 'popover' && (
        <PopoverMenu
          bottom={barBottom + BAR_HEIGHT + 10}
          groups={overlay.groups}
          onClose={() => setOverlay(null)}
          right={overlay.right}
        />
      )}
      {overlay?.kind === 'look' && page.look && (
        <ListLookSheet
          color={page.look.color}
          emoji={page.look.emoji}
          kind={page.look.kind}
          onChange={page.look.save}
          onClose={() => setOverlay(null)}
          progress={page.look.progress}
          title={page.title}
        />
      )}
      {overlay?.kind === 'menu' && <ActionsSheet actions={overlay.actions} onClose={() => setOverlay(null)} title={overlay.title} />}
      {overlay?.kind === 'find' && (
        <QuickFind
          current={view}
          library={library}
          onClose={() => setOverlay(null)}
          onOpenList={(target) => {
            setOverlay(null)
            if (target !== view) onNavigate(target)
          }}
          onOpenTask={(task) => {
            setOverlay(null)
            const target: ListView = task.projectId ? `project:${task.projectId}` : task.areaId ? `area:${task.areaId}` : 'inbox'
            if (target !== view) onNavigate(target)
          }}
          onOpenNote={(note) => {
            setOverlay(null)
            onOpenNote(note)
          }}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  listBox: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 62, paddingHorizontal: 16 },
  barStart: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  // room at the end for the bar along the bottom
  content: { paddingBottom: 140 },
  header: { paddingTop: 22, paddingBottom: 16, paddingHorizontal: 22 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, color: colors.textStrong, fontSize: 34, fontWeight: '700', letterSpacing: -0.5 },
  subtitle: { marginTop: 10, color: colors.text2, fontSize: 18, lineHeight: 24 },
  pageNotes: { marginTop: 12, marginHorizontal: -22 },
  // the Calendar's agenda: TODAY in the accent (another day's name muted), then the date
  agendaHeader: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 22, marginBottom: 4, marginHorizontal: 22 },
  agendaHeaderFirst: { marginTop: 10 },
  agendaDay: { color: colors.muted, fontSize: 14, fontWeight: '800', letterSpacing: 0.6 },
  agendaToday: { color: colors.accent },
  agendaDue: { color: colors.dangerText },
  agendaDate: { color: colors.text2, fontSize: 15, fontWeight: '600' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 28,
    marginBottom: 6,
    marginHorizontal: 22,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  listHeader: { marginTop: 30 },
  listTitle: { flexShrink: 1, color: colors.textStrong, fontSize: 19, fontWeight: '700' },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '600' },
  headingTitle: {
    flex: 1,
    padding: 0,
    outlineWidth: 0,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  // The agenda's headings: a day's big number with a line running on from it, the
  // day's name under the line; a month with the line over it. With nothing under them, they're fainter
  dayHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 24, marginBottom: 4, marginHorizontal: 22 },
  dayNumber: { color: colors.textStrong, fontSize: 30, lineHeight: 34, fontWeight: '700' },
  dayNumberEmpty: { color: colors.faint2 },
  dayLine: { flex: 1, marginTop: 5, paddingTop: 5, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  dayName: { color: colors.text2, fontSize: 16, fontWeight: '600' },
  monthHeading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    marginTop: 26,
    marginBottom: 6,
    marginHorizontal: 22,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  monthName: { color: colors.textStrong, fontSize: 18, fontWeight: '700' },
  monthRange: { color: colors.faint },
  headingQuiet: { color: colors.faint2 },
  empty: { paddingTop: 8, paddingHorizontal: 22, color: colors.muted, fontSize: 16 },
  projects: { marginTop: 18, paddingHorizontal: 22 },
  projectRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 50 },
  projectTitle: { flex: 1, color: colors.text, fontSize: 18, fontWeight: '500' },
  projectDone: { color: colors.muted },
  logged: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, marginTop: 36, paddingHorizontal: 22, paddingVertical: 8 },
  loggedText: { color: colors.muted, fontSize: 17 },
  loggedGap: { height: 18 },
  pressed: { opacity: 0.6 },
})
