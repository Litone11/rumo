import { signOut, type User } from 'firebase/auth'
import { useEffect, useMemo, useRef, useState } from 'react'
import { BuiltInIcon } from './components/BuiltInIcon'
import { CalendarView } from './components/calendar/CalendarView'
import { FloatingEditor, type Anchor } from './components/calendar/FloatingEditor'
import { Icon } from './components/Icon'
import { ListEditor, type ListEditing } from './components/ListEditor'
import { ListIcon } from './components/ListIcon'
import { NoteView } from './components/NoteView'
import { NotesSplit } from './components/NotesSplit'
import { notesOf } from '@rumo/core/notes'
import { Sidebar } from './components/Sidebar'
import { NEW_HEADING, TaskListView, type DropTarget, type TaskSection } from './components/TaskListView'
import { TaskEditor, type TaskDefaults } from './components/TaskEditor'
import { notchStyle, Toolbar, type ToolbarAction } from './components/Toolbar'
import { leftNotchStyle } from './components/WindowControls'
import { ListsContext } from '@rumo/core/ListsContext'
import { useLibrary } from '@rumo/core/useLibrary'
import { useToday } from '@rumo/core/useToday'
import { addDays, formatLong, formatRelative, fromKey, toKey } from '@rumo/core/dates'
import * as db from '@rumo/core/db'
import { firebase } from './lib/firebase'
import { areaColor, nextColor } from '@rumo/core/lists'
import {
  isDate,
  orderBetween,
  progressOf,
  search,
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
import type { Task, View } from '@rumo/core/types'

const idIn = (view: View, prefix: 'area:' | 'project:' | 'note:') =>
  view.startsWith(prefix) ? view.slice(prefix.length) : undefined

const SIDEBAR_KEY = 'rumo_sidebar'
const NOTES_KEY = 'rumo_notes_panel'

/** Whether a panel is shown, and a toggle for it; remembered on this device */
function useShown(key: string) {
  const [shown, setShown] = useState(() => {
    try {
      return localStorage.getItem(key) !== 'closed'
    } catch {
      return true
    }
  })
  const toggle = () =>
    setShown((open) => {
      try {
        localStorage.setItem(key, open ? 'closed' : 'open')
      } catch {
        // not remembered; it shows again next time
      }
      return !open
    })
  return [shown, toggle] as const
}

const weekdayName =new Intl.DateTimeFormat('en-GB', { weekday: 'long' })
const monthName = new Intl.DateTimeFormat('en-GB', { month: 'long' })

/** A task open in place: an existing one, or a new one with its starting list and date */
type Editing = { taskId?: string; defaults: TaskDefaults; focus?: 'when'; anchor?: Anchor; key: number }

export default function Workspace({ user }: { user: User }) {
  const uid = user.uid
  const today = useToday()
  const todayKey = toKey(today)
  const library = useLibrary(uid)
  const { tasks, projects, projectById, areaById, headingsOf, completedProjects } = library

  const [view, setView] = useState<View>('today')
  const [selectedDate, setSelectedDate] = useState(today)
  const [taskEdit, setTaskEdit] = useState<Editing | null>(null)
  const [editing, setEditing] = useState<ListEditing | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')

  // the sidebar and the notes panel can each be hidden; remembered on this device
  const [sidebarOpen, toggleSidebar] = useShown(SIDEBAR_KEY)
  const [notesOpen, toggleNotes] = useShown(NOTES_KEY)

  const project = projectById.get(idIn(view, 'project:') ?? '')
  const area = areaById.get(idIn(view, 'area:') ?? '')
  const note = library.notes.find((item) => item.id === idIn(view, 'note:'))

  // A list or note that was open and then got deleted (here or on another device) falls back to Today.
  // One just created may not be in the snapshot yet, so only those already seen count.
  const seenLists = useRef(new Set<string>())
  useEffect(() => {
    const id = idIn(view, 'project:') ?? idIn(view, 'area:') ?? idIn(view, 'note:')
    if (!id) return
    if (project || area || note) seenLists.current.add(id)
    else if (seenLists.current.has(id)) setView('today')
  }, [view, project, area, note])

  const taskDefaults = (): TaskDefaults => {
    if (project) return { projectId: project.id }
    if (area) return { areaId: area.id }
    if (view === 'inbox' || view === 'anytime') return {}
    if (view === 'someday') return { when: SOMEDAY }
    if (view === 'upcoming') return { when: toKey(addDays(today, 1)) }
    if (view === 'calendar') return { when: toKey(selectedDate) }
    return { when: todayKey }
  }
  // the + opens a new task centred in the calendar; clicked tasks and days pass an anchor instead
  const newTask = () => setTaskEdit({ defaults: taskDefaults(), key: Date.now() })
  const openTask = (task: Task, focus?: 'when', anchor?: Anchor) =>
    setTaskEdit({ taskId: task.id, defaults: {}, focus, anchor, key: Date.now() })
  const editingTask = taskEdit?.taskId ? tasks.find((task) => task.id === taskEdit.taskId) : undefined

  // ⌘N / ⌘F / Esc, plus the native "New Task" menu item
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey
      if (mod && event.key.toLowerCase() === 'n') {
        event.preventDefault()
        // a task already open saves first (it closes on its own), then the new one opens
        if (!taskEdit) newTask()
      } else if (mod && event.key === '\\') {
        event.preventDefault()
        toggleSidebar()
      } else if (mod && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        setSearchOpen(true)
      } else if (event.key === 'Escape' && !taskEdit) {
        setEditing(null)
        closeSearch()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    const offNewTask = window.electronAPI?.onNewTask(() =>
      newTask(),
    )
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      offNewTask?.()
    }
  })

  const closeSearch = () => {
    setSearchOpen(false)
    setQuery('')
  }

  const navigate = (next: View) => {
    closeSearch()
    setView(next)
  }

  const counts = useMemo(
    () => ({
      inbox: selectInbox(tasks).length,
      today: selectToday(tasks, todayKey).filter((task) => !task.completed).length,
    }),
    [tasks, todayKey],
  )

  // ─── Row actions ─────────────────────────────────────────

  const commitEditing = (draft: Parameters<Parameters<typeof TaskEditor>[0]['onCommit']>[0]) => {
    if (draft && taskEdit?.taskId) db.updateTask(uid, taskEdit.taskId, draft)
    else if (draft) db.addTask(uid, draft)
    setTaskEdit(null)
  }

  const renderEditor = (task?: Task) =>
    taskEdit && (
      <TaskEditor
        defaults={taskEdit.defaults}
        key={taskEdit.key}
        onCommit={commitEditing}
        onTrash={
          task
            ? () => {
                db.trashTask(uid, task.id)
                setTaskEdit(null)
              }
            : undefined
        }
        startWith={taskEdit.focus}
        task={task}
        today={today}
      />
    )

  // Where a new task is written: the section it will land in, else the end of the list
  const newIn =
    taskEdit && !taskEdit.taskId
      ? view === 'upcoming' && taskEdit.defaults.when
        ? taskEdit.defaults.when
        : project
          ? 'none'
          : 'main'
      : undefined

  const rowHandlers = {
    today,
    todayKey,
    onToggle: (task: Task) => db.toggleTask(uid, task, today),
    onOpen: openTask,
    onTrash: (task: Task) => db.trashTask(uid, task.id),
    editingId: editingTask?.id,
    newIn,
    renderEditor,
  }

  const listName = (task: Task) => {
    const list = task.projectId ? projectById.get(task.projectId) : task.areaId ? areaById.get(task.areaId) : undefined
    return list ? (list.emoji ? `${list.emoji} ${list.title}` : list.title) : undefined
  }
  // open tasks for today already carry the star, so they don't also say "Today"
  const whenLabel = (task: Task) =>
    task.when === SOMEDAY
      ? 'Someday'
      : isDate(task.when) && !(task.when === todayKey && !task.completed)
        ? formatRelative(task.when, today)
        : undefined
  // Today shows where each task comes from; overdue ones also say since when
  const todayMeta = (task: Task) =>
    [isDate(task.when) && task.when < todayKey ? formatRelative(task.when, today) : undefined, listName(task)]
      .filter(Boolean)
      .join(' · ') || undefined

  /**
   * A dragged task lands between its new neighbours. Dropping it under another
   * heading moves it there; onto another day (Upcoming) reschedules it.
   */
  const moveTask = (sections: TaskSection[]) => (task: Task, target: DropTarget) => {
    const section = sections.find((item) => item.id === target.sectionId)
    if (!section) return
    const others = section.tasks.filter((item) => item.id !== task.id)
    const order = orderBetween(others[target.index - 1]?.order, others[target.index]?.order)
    // dropping onto one of Upcoming's days reschedules the task; months and years only reorder
    if (view === 'upcoming' && section.variant === 'day' && task.when !== section.id) {
      db.updateTask(uid, task.id, { ...task, when: section.id })
    }
    db.moveTask(uid, task.id, {
      order,
      ...(project ? { headingId: section.id === 'none' ? null : section.id } : {}),
    })
  }

  // ─── Notes ───────────────────────────────────────────────

  // The list whose notes show beside its tasks: a project, an area, or the Inbox for notes in no list
  const notesList: db.NoteList | null = project
    ? { projectId: project.id }
    : area
      ? { areaId: area.id }
      : view === 'inbox'
        ? {}
        : null
  const listNotes = notesList
    ? notesOf(library.notes, notesList, { project: (id) => projectById.has(id), area: (id) => areaById.has(id) })
    : []

  // where an open note belongs, for its way back (a list that's gone sends it to the Inbox)
  const homeOf = (item: NonNullable<typeof note>): { view: View; name: string; list: db.NoteList } => {
    const inProject = item.projectId ? projectById.get(item.projectId) : undefined
    if (inProject) return { view: `project:${inProject.id}`, name: inProject.title, list: { projectId: inProject.id } }
    const inArea = item.areaId ? areaById.get(item.areaId) : undefined
    if (inArea) return { view: `area:${inArea.id}`, name: inArea.title, list: { areaId: inArea.id } }
    return { view: 'inbox', name: 'Inbox', list: {} }
  }

  // a note the cloud refuses (e.g. its rules aren't deployed yet) would leave an empty page behind
  const newNote = (list: db.NoteList) => {
    const id = db.addNote(uid, list, () => {
      setView((current) => (current === `note:${id}` ? 'today' : current))
      window.alert('Couldn’t create the note: the database refused it. Check that the Firestore rules are deployed.')
    })
    navigate(`note:${id}`)
  }

  // ─── Lists: new / edit / complete ────────────────────────

  const usedColors = [...projects.map((item) => item.color), ...library.areas.map(areaColor)]
  const newProject = (areaId?: string) => setEditing({ kind: 'project', areaId, color: nextColor(usedColors) })
  const newArea = () => setEditing({ kind: 'area', color: nextColor(usedColors) })

  const saveProject: Parameters<typeof ListEditor>[0]['onSaveProject'] = (draft) => {
    if (editing?.kind !== 'project') return
    // the editor saves as you go: updates while it's open, the create when it closes
    if (editing.project) db.updateProject(uid, editing.project.id, draft)
    else navigate(`project:${db.addProject(uid, draft)}`)
  }

  const saveArea: Parameters<typeof ListEditor>[0]['onSaveArea'] = (draft) => {
    if (editing?.kind !== 'area') return
    if (editing.area) db.updateArea(uid, editing.area.id, draft)
    else navigate(`area:${db.addArea(uid, draft)}`)
  }

  const deleteEditing = () => {
    if (editing?.kind === 'project' && editing.project) {
      db.deleteProject(uid, editing.project, library.headings, tasks)
    }
    if (editing?.kind === 'area' && editing.area) db.deleteArea(uid, editing.area, projects, tasks)
    setEditing(null)
    navigate('today')
  }

  const completeEditing = () => {
    if (editing?.kind !== 'project' || !editing.project) return
    db.setProjectCompleted(uid, editing.project.id, !editing.project.completedAt)
    setEditing(null)
    if (!editing.project.completedAt) navigate('logbook')
  }

  const restore = (task: Task) => {
    const listExists = task.projectId
      ? projectById.has(task.projectId)
      : task.areaId
        ? areaById.has(task.areaId)
        : true
    db.restoreTask(uid, task, listExists)
  }

  // ─── Toolbar: adding things lives here, plus the page's own extras ─

  const toolbarActions: ToolbarAction[] = [
    { label: 'New task', icon: 'plus', onClick: newTask, shortcut: '⌘N' },
    ...(!searchOpen && (notesList || note)
      ? [{ label: 'New note', icon: 'note-plus' as const, onClick: () => newNote(note ? homeOf(note).list : notesList!) }]
      : []),
    ...(project && !searchOpen
      ? [{ label: 'New heading', icon: 'heading' as const, onClick: () => db.addHeading(uid, project.id, NEW_HEADING) }]
      : []),
    ...(area && !searchOpen
      ? [{ label: 'New project', icon: 'project' as const, onClick: () => newProject(area.id) }]
      : []),
    { label: 'Calendar', icon: 'calendar', onClick: () => navigate('calendar'), pressed: !searchOpen && view === 'calendar' },
    { label: 'Upcoming', icon: 'upcoming', onClick: () => navigate('upcoming'), pressed: !searchOpen && view === 'upcoming' },
    ...(notesList && !searchOpen
      ? [{ label: notesOpen ? 'Hide notes' : 'Show notes', icon: 'notes-panel' as const, onClick: toggleNotes, pressed: notesOpen }]
      : []),
    { label: 'Search', icon: 'search', onClick: () => setSearchOpen(true), pressed: searchOpen, shortcut: '⌘F' },
  ]

  // ─── Content ─────────────────────────────────────────────

  const single = (items: Task[]): TaskSection[] => [{ id: 'main', tasks: items }]

  const renderContent = () => {
    if (!searchOpen && view.startsWith('note:')) {
      // a note just made shows once the snapshot has it
      return note ? (
        <NoteView
          key={note.id}
          listName={homeOf(note).name}
          note={note}
          onBack={() => navigate(homeOf(note).view)}
          onDelete={() => {
            db.deleteNote(uid, note.id)
            navigate(homeOf(note).view)
          }}
          onSave={(fields) => db.updateNote(uid, note.id, fields)}
        />
      ) : (
        <main className="content list-view" />
      )
    }

    if (searchOpen) {
      return (
        <TaskListView
          {...rowHandlers}
          emptyText={query.trim() ? 'No matches.' : undefined}
          getMeta={(task) => [whenLabel(task), listName(task)].filter(Boolean).join(' · ') || undefined}
          headerAction={
            <button aria-label="Close search" className="icon-button is-round" onClick={closeSearch}>
              <Icon name="close" size={18} />
            </button>
          }
          sections={single(search(tasks, query))}
          title="Search"
        >
          <input
            aria-label="Search tasks"
            autoFocus
            className="search-input"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tasks"
            value={query}
          />
        </TaskListView>
      )
    }

    if (project) {
      const own = selectProject(tasks, project.id)
      const headings = headingsOf(project.id)
      const known = new Set(headings.map((heading) => heading.id))
      const sections: TaskSection[] = [
        { id: 'none', tasks: own.filter((task) => !task.headingId || !known.has(task.headingId)) },
        ...headings.map((heading) => ({
          id: heading.id,
          title: heading.title,
          tasks: own.filter((task) => task.headingId === heading.id),
          heading: {
            onRename: (title: string) => db.renameHeading(uid, heading.id, title),
            onDelete: () => db.deleteHeading(uid, heading, tasks),
          },
        })),
      ]
      return (
        <TaskListView
          {...rowHandlers}
          emptyText={headings.length ? undefined : 'No tasks yet.'}
          getMeta={whenLabel}
          icon={
            <ListIcon
              color={project.color}
              emoji={project.emoji}
              kind="project"
              progress={progressOf(tasks, project.id)}
              size="large"
            />
          }
          onEdit={() => setEditing({ kind: 'project', project, color: project.color })}
          onMove={moveTask(sections)}
          reorderable
          sections={sections}
          subtitle={project.notes}
          title={project.title}
        />
      )
    }

    if (area) {
      const areaProjects = projects.filter((item) => item.areaId === area.id)
      const sections = single(selectArea(tasks, area.id))
      return (
        <TaskListView
          {...rowHandlers}
          emptyText={areaProjects.length ? undefined : 'No tasks yet.'}
          getMeta={whenLabel}
          icon={<ListIcon color={areaColor(area)} emoji={area.emoji} kind="area" size="large" />}
          onEdit={() => setEditing({ kind: 'area', area, color: areaColor(area) })}
          onMove={moveTask(sections)}
          reorderable
          sections={sections}
          title={area.title}
        >
          <section aria-label="Projects" className="project-list">
            {areaProjects.map((item) => (
              <button className="project-row" key={item.id} onClick={() => navigate(`project:${item.id}`)}>
                <ListIcon color={item.color} emoji={item.emoji} kind="project" progress={progressOf(tasks, item.id)} />
                <span>{item.title}</span>
              </button>
            ))}
          </section>
        </TaskListView>
      )
    }

    switch (view) {
      case 'calendar':
        return (
          <>
            <CalendarView
              onCreate={(date, anchor, time) => {
                setSelectedDate(date)
                setTaskEdit({ defaults: { when: toKey(date), time }, anchor, key: Date.now() })
              }}
              onOpen={(task, anchor) => openTask(task, undefined, anchor)}
              onSelect={setSelectedDate}
              selected={selectedDate}
              tasks={tasks}
              today={today}
            />
            {taskEdit && <FloatingEditor anchor={taskEdit.anchor}>{renderEditor(editingTask)}</FloatingEditor>}
          </>
        )

      case 'inbox': {
        const sections = single(selectInbox(tasks))
        return (
          <TaskListView
            {...rowHandlers}
            emptyText="Inbox zero."
            icon={<BuiltInIcon list="inbox" size={38} />}
              onMove={moveTask(sections)}
            reorderable
            sections={sections}
            title="Inbox"
          />
        )
      }

      case 'upcoming': {
        const sections: TaskSection[] = selectUpcoming(tasks, today).map((section) => {
          if (section.kind === 'day') {
            return {
              id: section.id,
              variant: 'day' as const,
              badge: <span className="day-number-big">{section.date.getDate()}</span>,
              title: section.id === toKey(addDays(today, 1)) ? 'Tomorrow' : weekdayName.format(section.date),
              tasks: section.tasks,
            }
          }
          return {
            id: section.id,
            variant: 'period' as const,
            title: section.kind === 'month' ? monthName.format(section.date) : String(section.year),
            tasks: section.tasks,
          }
        })
        return (
          <TaskListView
            {...rowHandlers}
            getContext={listName}
            icon={<BuiltInIcon list="upcoming" size={38} />}
              onMove={moveTask(sections)}
            reorderable
            sections={sections}
            title="Upcoming"
          />
        )
      }

      case 'anytime': {
        const byList = selectAnytime(tasks, todayKey)
        const lists = [
          ...projects.filter((item) => !item.areaId || !areaById.has(item.areaId)).map((item) => `project:${item.id}`),
          ...library.areas.flatMap((item) => [
            `area:${item.id}`,
            ...projects.filter((p) => p.areaId === item.id).map((p) => `project:${p.id}`),
          ]),
        ]
        const sections: TaskSection[] = lists
          .filter((key) => byList.has(key))
          .map((key) => {
            const isProject = key.startsWith('project:')
            const list = isProject ? projectById.get(key.slice(8))! : areaById.get(key.slice(5))!
            return {
              id: key,
              title: list.title,
              badge: (
                <ListIcon
                  color={isProject ? (list as typeof projects[number]).color : areaColor(list)}
                  emoji={list.emoji}
                  kind={isProject ? 'project' : 'area'}
                />
              ),
              tasks: byList.get(key)!,
            }
          })
        return (
          <TaskListView
            {...rowHandlers}
            emptyText="Nothing here. Tasks in your projects and areas show up here."
            getMeta={whenLabel}
            icon={<BuiltInIcon list="anytime" size={38} />}
              sections={sections}
            title="Anytime"
          />
        )
      }

      case 'someday': {
        const sections = single(selectSomeday(tasks))
        return (
          <TaskListView
            {...rowHandlers}
            emptyText="Nothing parked for later."
            getMeta={listName}
            icon={<BuiltInIcon list="someday" size={38} />}
              onMove={moveTask(sections)}
            reorderable
            sections={sections}
            title="Someday"
          />
        )
      }

      case 'logbook':
        return (
          <TaskListView
            {...rowHandlers}
            emptyText={completedProjects.length ? undefined : 'Completed tasks will appear here.'}
            getMeta={(task) => (task.completedAt ? formatRelative(task.completedAt.slice(0, 10), today) : undefined)}
            icon={<BuiltInIcon list="logbook" size={38} />}
            sections={single(selectLogbook(tasks))}
            title="Logbook"
          >
            {completedProjects.length > 0 && (
              <section aria-label="Completed projects" className="project-list">
                {completedProjects.map((item) => (
                  <button className="project-row is-done" key={item.id} onClick={() => navigate(`project:${item.id}`)}>
                    <ListIcon color={item.color} emoji={item.emoji} kind="project" progress={1} />
                    <span>{item.title}</span>
                  </button>
                ))}
              </section>
            )}
          </TaskListView>
        )

      case 'trash': {
        const trashed = selectTrash(tasks)
        return (
          <TaskListView
            {...rowHandlers}
            emptyText="The Trash is empty."
            getMeta={listName}
            headerAction={
              trashed.length > 0 && (
                <button className="pill-button" onClick={() => db.emptyTrash(uid, tasks)}>
                  Empty Trash
                </button>
              )
            }
            icon={<BuiltInIcon list="trash" size={38} />}
            onRestore={restore}
            sections={single(trashed)}
            title="Trash"
            trashed
          />
        )
      }

      default: {
        const sections = single(selectToday(tasks, todayKey))
        return (
          <TaskListView
            {...rowHandlers}
            emptyText="Nothing for today."
            getMeta={todayMeta}
            showTodayStar={false}
            icon={<BuiltInIcon list="today" size={38} />}
              onMove={moveTask(sections)}
            reorderable
            sections={sections}
            subtitle={formatLong(today)}
            title="Today"
          />
        )
      }
    }
  }

  return (
    <ListsContext.Provider value={library}>
      <div
        className={`app-shell${sidebarOpen ? '' : ' is-sidebar-collapsed'}`}
        style={{ ...notchStyle(toolbarActions.length), ...leftNotchStyle(!sidebarOpen) }}
      >
        <Sidebar
          account={user.email ?? undefined}
          counts={counts}
          onNavigate={navigate}
          onNewArea={newArea}
          onNewProject={() => newProject()}
          onReorder={(kind, id, order) => db.moveList(uid, kind, id, order)}
          onSignOut={() => firebase && signOut(firebase.auth)}
          folded={!sidebarOpen}
          onToggle={toggleSidebar}
          progress={(projectId) => progressOf(tasks, projectId)}
          view={searchOpen ? null : view}
        />

        {notesList && notesOpen && !searchOpen ? (
          <NotesSplit notes={listNotes} onHide={toggleNotes} onOpen={(item) => navigate(`note:${item.id}`)}>
            {renderContent()}
          </NotesSplit>
        ) : (
          renderContent()
        )}

        <Toolbar actions={toolbarActions} />


        {editing && (
          <ListEditor
            editing={editing}
            onClose={() => setEditing(null)}
            onComplete={completeEditing}
            onDelete={deleteEditing}
            onSaveArea={saveArea}
            onSaveProject={saveProject}
            taskCount={
              editing.kind === 'project' && editing.project ? selectProject(tasks, editing.project.id).length : 0
            }
          />
        )}
      </div>
    </ListsContext.Provider>
  )
}
