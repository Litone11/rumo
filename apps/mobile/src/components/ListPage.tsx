import { addDays, formatLong, formatRelative, fromKey, toKey } from '@rumo/core/dates'
import * as db from '@rumo/core/db'
import { areaColor, nextColor } from '@rumo/core/lists'
import {
  groupByDate,
  groupDeadlinesByDate,
  isDate,
  progressOf,
  selectAnytime,
  selectArea,
  selectInbox,
  selectLogbook,
  selectProject,
  selectSomeday,
  selectToday,
  selectTrash,
  selectUpcoming,
  SOMEDAY,
} from '@rumo/core/tasks'
import type { Project, Task, TaskDraft, View as ListView } from '@rumo/core/types'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { LayoutAnimation, Pressable, SectionList, Share, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Library } from '../library'
import { createList } from '../lists'
import { colors, tint } from '../theme'
import { ActionBar, BAR_HEIGHT, COMPACT_WIDTH, useBarBottom } from './ActionBar'
import { BuiltInIcon, type BuiltIn } from './BuiltInIcon'
import { DotsIcon, Icon } from './Icons'
import { InlineTitle } from './InlineTitle'
import { ListIcon } from './ListIcon'
import { MonthCalendar } from './MonthCalendar'
import { NavBar } from './NavBar'
import { PillButton, RoundButton } from './RoundButton'
import { ActionsSheet, MoveSheet, PopoverMenu, QuickFind, RepeatSheet, WhenSheet, type SheetAction } from './Sheets'
import { draftOf, TaskEditor, type TaskDefaults, type TaskEditorHandle } from './TaskEditor'
import { TaskRow, todayContext } from './TaskRow'
import { Text } from './Text'

/** A run of tasks under an optional title: a heading, a day, a list */
type Section = {
  key: string
  title?: string
  badge?: ReactNode
  /**
   * Upcoming's single days get a big day number; a project's headings are
   * coloured capitals that can be renamed; a list's group links to the list
   */
  variant?: 'day' | 'period' | 'heading' | 'list' | 'calendar'
  /** a list group's own list */
  target?: ListView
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
   * list's name then goes small in the bar, beside back, to leave it room
   */
  pinned?: ReactNode
  /** projects and areas are renamed in place, by editing the title */
  rename?: (title: string) => void
}

/** A task open in place: an existing one, or a new one at the end of the list */
type Editing = { taskId?: string; defaults: TaskDefaults; key: number }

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
  | null

const weekdayName = new Intl.DateTimeFormat('en-GB', { weekday: 'long' })
const monthName = new Intl.DateTimeFormat('en-GB', { month: 'long' })

const single = (tasks: Task[]): Section[] => [{ key: 'all', data: tasks }]

const NEW_HEADING = 'New heading'

/** To-dos as plain text, for the share sheet: title, notes, then the steps ticked or not */
const shareText = (items: Pick<Task, 'title' | 'notes' | 'checklist'>[]) =>
  items
    .map((task) =>
      [task.title, task.notes, ...(task.checklist ?? []).map((step) => `${step.done ? '☑' : '☐'} ${step.title}`)]
        .filter(Boolean)
        .join('\n'),
    )
    .join('\n\n')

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
  newTaskRequest = 0,
  onBack,
  onNavigate,
}: {
  uid: string
  view: ListView
  library: Library
  today: Date
  /** a list just made: its name is selected, ready to type */
  fresh?: boolean
  /** a list with notes beside it: the button that shows them, and a new note made in it */
  notes?: { onShow: () => void; onNew: () => void }
  /** goes up when the notes page asks for a new to-do here */
  newTaskRequest?: number
  onBack: () => void
  onNavigate: (view: ListView) => void
}) {
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const barBottom = useBarBottom()
  const todayKey = toKey(today)
  const { tasks, projects, projectById, areaById, headingsOf } = library
  const [editing, setEditing] = useState<Editing | null>(null)
  const [overlay, setOverlay] = useState<Overlay>(null)
  // to-dos picked by swiping left, for the action bar; tapping more adds them, as in Things
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [showLogged, setShowLogged] = useState(false)
  // the Calendar's chosen day; new to-dos made there land on it
  const [day, setDay] = useState(todayKey)
  const tasksByDate = useMemo(() => (view === 'calendar' ? groupByDate(tasks) : new Map<string, Task[]>()), [view, tasks])
  const deadlinesByDate = useMemo(
    () => (view === 'calendar' ? groupDeadlinesByDate(tasks) : new Map<string, Task[]>()),
    [view, tasks],
  )
  // a list just made shows its name field empty until it's first named
  const [unnamed] = useState(fresh)
  const [focusHeading, setFocusHeading] = useState<string | null>(null)
  const editor = useRef<TaskEditorHandle>(null)
  const list = useRef<SectionList<Task, Section>>(null)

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
        }
      }
    }

    const builtIn = (item: BuiltIn) => <BuiltInIcon list={item} size={34} />

    switch (view) {
      case 'inbox':
        return { title: 'Inbox', icon: builtIn('inbox'), sections: single(selectInbox(tasks)), emptyText: 'Inbox zero.', defaults: {} }

      case 'upcoming':
        return {
          title: 'Upcoming',
          icon: builtIn('upcoming'),
          context: listName,
          showDate: false,
          defaults: { when: toKey(addDays(today, 1)) },
          sections: selectUpcoming(tasks, today).map((section) =>
            section.kind === 'day'
              ? {
                  key: section.id,
                  variant: 'day' as const,
                  badge: (
                    <Text style={[styles.dayNumber, section.tasks.length === 0 && styles.dayNumberEmpty]}>
                      {section.date.getDate()}
                    </Text>
                  ),
                  title: section.id === toKey(addDays(today, 1)) ? 'Tomorrow' : weekdayName.format(section.date),
                  data: section.tasks,
                }
              : {
                  key: section.id,
                  variant: 'period' as const,
                  title: section.kind === 'month' ? monthName.format(section.date) : String(section.year),
                  data: section.tasks,
                },
          ),
        }

      case 'calendar': {
        const date = fromKey(day)
        const dayLabel = day === todayKey ? 'Today' : formatLong(date)
        // the agenda's heading: TODAY (or the weekday) in capitals, then the date
        const relative =
          day === todayKey ? 'Today' : day === toKey(addDays(today, 1)) ? 'Tomorrow' : day === toKey(addDays(today, -1)) ? 'Yesterday' : weekdayName.format(date)
        const agendaBadge = <Text style={[styles.agendaDay, day === todayKey && styles.agendaToday]}>{relative.toUpperCase()}</Text>
        const due = deadlinesByDate.get(day) ?? []
        return {
          title: 'Calendar',
          icon: <BuiltInIcon list="calendar" size={24} />,
          pinned: (
            <MonthCalendar
              colorOf={library.colorOf}
              deadlinesByDate={deadlinesByDate}
              onSelect={(key) => {
                smoothly()
                setDay(key)
              }}
              selected={day}
              tasksByDate={tasksByDate}
              today={today}
            />
          ),
          sections: [
            {
              key: 'day',
              badge: agendaBadge,
              title: `${date.getDate()} ${monthName.format(date)}`,
              variant: 'calendar' as const,
              data: tasksByDate.get(day) ?? [],
            },
            ...(due.length
              ? [{ key: 'due', badge: <Text style={[styles.agendaDay, styles.agendaDue]}>DUE</Text>, variant: 'calendar' as const, data: due }]
              : []),
          ],
          emptyText: `Nothing planned for ${dayLabel === 'Today' ? 'today' : dayLabel}.`,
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
          emptyText: 'Nothing for today.',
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
    listName,
    listOrder,
    today,
    todayKey,
    day,
    tasksByDate,
    deadlinesByDate,
  ])

  // a project's finished to-dos, shown at the end on request, as in Things
  const logged = useMemo(
    () =>
      view.startsWith('project:')
        ? tasks.filter((task) => task.completed && !task.deletedAt && task.projectId === view.slice(8))
        : [],
    [view, tasks],
  )

  // ─── Actions ─────────────────────────────────────────────

  const toggle = useCallback(
    (task: Task) => {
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
      if (task.deletedAt) return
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

  const newTask = () => {
    if (!page.defaults) return
    smoothly()
    editor.current?.commit()
    setEditing({ defaults: page.defaults, key: Date.now() })
    // the new to-do opens at the end of the list
    requestAnimationFrame(() => list.current?.getScrollResponder()?.scrollToEnd({ animated: true }))
  }

  // the notes page's + to-do slides back here and opens one
  const lastRequest = useRef(newTaskRequest)
  useEffect(() => {
    if (newTaskRequest === lastRequest.current) return
    lastRequest.current = newTaskRequest
    newTask()
  })

  const commit = (draft: TaskDraft | null) => {
    if (draft && editing?.taskId) db.updateTask(uid, editing.taskId, draft)
    else if (draft) db.addTask(uid, draft)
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
    const empty = withLogged.every((section) => section.data.length === 0) && view !== 'upcoming'
    // headings in an empty project still show, so it's clear where to-dos will go; so does the agenda's day
    return empty && !withLogged.some((section) => section.variant === 'heading' || section.variant === 'calendar') ? [] : withLogged
  }, [page.sections, logged, showLogged, view])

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

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.bar}>
        <View style={styles.barStart}>
          <RoundButton label="Lists" onPress={onBack}>
            <Icon color={colors.text} name="chevron-left" size={24} strokeWidth={2.4} />
          </RoundButton>
          {notes && (
            <RoundButton label="Notes" onPress={notes.onShow}>
              <Icon color={colors.text} name="notes" size={22} strokeWidth={2} />
            </RoundButton>
          )}
          {page.pinned && (
            <View style={styles.barTitle}>
              {page.icon}
              <Text numberOfLines={1} role="heading" style={styles.barTitleText}>
                {page.title}
              </Text>
            </View>
          )}
        </View>
        {editing ? (
          <PillButton label="Done" onPress={() => editor.current?.commit()} />
        ) : selecting ? (
          <PillButton label="Done" onPress={endSelection} />
        ) : actions.length ? (
          <RoundButton label="More" onPress={() => setOverlay({ kind: 'menu', title: page.title, actions })}>
            <DotsIcon color={colors.text} size={22} />
          </RoundButton>
        ) : null}
      </View>

      {page.pinned}

      <SectionList
        ListEmptyComponent={page.emptyText && !editing ? <Text style={styles.empty}>{page.emptyText}</Text> : undefined}
        ListFooterComponent={
          <>
            {editing && !editing.taskId && editorFor()}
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
              <Pressable onPress={() => setShowLogged(!showLogged)} role="button" style={styles.logged}>
                <Text style={styles.loggedText}>
                  {showLogged ? 'Hide logged items' : `Show ${logged.length} logged item${logged.length === 1 ? '' : 's'}`}
                </Text>
              </Pressable>
            )}
          </>
        }
        ListHeaderComponent={
          // with a pinned panel, the name is up in the bar already
          page.pinned ? undefined : (
          <View style={styles.header}>
            <View style={styles.titleRow}>
              {page.icon}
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
          </View>
          )
        }
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={styles.content}
        keyExtractor={(task) => task.id}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        onScrollEndDrag={(event) => {
          if (event.nativeEvent.contentOffset.y < -PULL_TO_FIND && !editing) setOverlay({ kind: 'find' })
        }}
        ref={list}
        renderItem={({ item }) =>
          editing?.taskId === item.id ? (
            editorFor(editingTask ?? item)
          ) : (
            <TaskRow
              agendaColor={view === 'calendar' ? library.colorOf(item) : undefined}
              context={page.context?.(item)}
              onOpen={selecting ? toggleSelected : open}
              onSelect={toggleSelected}
              onToggle={toggle}
              onWhen={onWhen}
              selected={selected.has(item.id)}
              showDate={page.showDate}
              showStar={page.showStar}
              task={item}
              todayKey={todayKey}
            />
          )
        }
        renderSectionFooter={({ section }) =>
          section.variant === 'calendar' && section.data.length === 0 && !editing ? (
            <Text style={styles.empty}>Nothing planned.</Text>
          ) : null
        }
        renderSectionHeader={({ section }) => {
          if (section.variant === 'heading') {
            return (
              <View style={styles.sectionHeader}>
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
              </View>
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
              <View style={styles.agendaHeader}>
                {section.badge}
                {section.title ? <Text style={styles.agendaDate}>{section.title}</Text> : null}
              </View>
            )
          }
          if (!section.title) return section.key === 'logged' ? <View style={styles.loggedGap} /> : null
          return (
            <View style={[styles.sectionHeader, section.variant === 'day' && styles.dayHeader]}>
              {section.badge}
              <Text style={[styles.sectionTitle, section.variant === 'day' && styles.dayTitle, section.variant === 'period' && styles.periodTitle]}>
                {section.title}
              </Text>
            </View>
          )
        }}
        sections={sections}
        stickySectionHeadersEnabled={false}
      />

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

      {!editing && !selecting && (
        <NavBar
          actions={[
            ...(page.defaults ? [{ label: 'New To-Do', icon: 'plus' as const, onPress: newTask }] : []),
            ...(notes ? [{ label: 'New Note', icon: 'note-plus' as const, onPress: notes.onNew }] : []),
            { label: 'Calendar', icon: 'calendar', active: view === 'calendar', onPress: () => view !== 'calendar' && onNavigate('calendar') },
            { label: 'Upcoming', icon: 'upcoming', active: view === 'upcoming', onPress: () => view !== 'upcoming' && onNavigate('upcoming') },
            { label: 'Search', icon: 'search', onPress: () => setOverlay({ kind: 'find' }) },
          ]}
        />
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
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 62, paddingHorizontal: 16 },
  barStart: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  // a list's name beside back, when a pinned panel takes the room its big title had
  barTitle: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 9, marginLeft: 4 },
  barTitleText: { flexShrink: 1, color: colors.textStrong, fontSize: 22, fontWeight: '700', letterSpacing: -0.3 },
  // room at the end for the bar along the bottom
  content: { paddingBottom: 140 },
  header: { paddingTop: 22, paddingBottom: 16, paddingHorizontal: 22 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, color: colors.textStrong, fontSize: 34, fontWeight: '700', letterSpacing: -0.5 },
  subtitle: { marginTop: 10, color: colors.text2, fontSize: 18, lineHeight: 24 },
  // the Calendar's agenda: TODAY in the accent (another day's name muted), then the date
  agendaHeader: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 22, marginBottom: 4, marginHorizontal: 22 },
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
  dayHeader: { alignItems: 'baseline', marginTop: 20 },
  dayNumber: { color: colors.textStrong, fontSize: 28, fontWeight: '700' },
  dayNumberEmpty: { color: colors.faint2 },
  dayTitle: { color: colors.muted, fontWeight: '500' },
  periodTitle: { fontSize: 21, fontWeight: '700', color: colors.textStrong },
  empty: { paddingTop: 8, paddingHorizontal: 22, color: colors.muted, fontSize: 16 },
  projects: { marginTop: 18, paddingHorizontal: 22 },
  projectRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 50 },
  projectTitle: { flex: 1, color: colors.text, fontSize: 18, fontWeight: '500' },
  projectDone: { color: colors.muted },
  logged: { marginTop: 36, paddingHorizontal: 22, paddingVertical: 8 },
  loggedText: { color: colors.muted, fontSize: 17 },
  loggedGap: { height: 18 },
  pressed: { opacity: 0.6 },
})
