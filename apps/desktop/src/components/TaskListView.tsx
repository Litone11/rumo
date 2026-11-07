import { useState, type DragEvent, type ReactNode } from 'react'
import type { Task } from '@rumo/core/types'
import { Icon } from './Icon'
import type { EditorFocus } from './TaskEditor'
import { TaskRow } from './TaskRow'

/** The title a new heading starts with; it opens ready to be typed over */
export const NEW_HEADING = 'New heading'

/** A run of tasks under an optional title: a heading, a day, a list */
export type TaskSection = {
  id: string
  title?: string
  /** shown before the title, e.g. a list badge */
  badge?: ReactNode
  tasks: Task[]
  /** a project heading: its title can be renamed and it can be removed */
  heading?: { onRename: (title: string) => void; onDelete: () => void }
  /** Upcoming's single days get a big day number; months and years show each task's date */
  variant?: 'day' | 'period'
  /** what else is on this day, under its title: its notes */
  extra?: ReactNode
}

/** Where a dragged task should go: a section, and its index in that section's (other) tasks */
export type DropTarget = { sectionId: string; index: number }

// keep in step with the transition in index.css
const SLIDE_MS = 170
// long enough for the gap to be drawn in its first place before it may slide
const SETTLE_MS = 30
const SAVE_WAIT_MS = 1500

/** A task being dragged: how tall its row was, where it came from and where the gap is now */
type Drag = {
  id: number
  task: Task
  size: number
  home: DropTarget
  target: DropTarget
  /** the gap slides as it moves (not yet in its first place, where it mustn't animate) */
  sliding: boolean
  /** let go and saved: the gap stays until the list comes back in its new order */
  landed: boolean
}

export function TaskListView({
  title,
  subtitle,
  sections,
  completed = [],
  emptyText,
  getMeta,
  getContext,
  today,
  todayKey,
  trashed = false,
  reorderable = false,
  showTodayStar = true,
  editingId,
  newIn,
  renderEditor,
  onToggle,
  onOpen,
  onTrash,
  onRestore,
  onMove,
  onMenu,
  menuTaskId,
  onEdit,
  icon,
  headerAction,
  children,
}: {
  title: string
  subtitle?: string
  sections: TaskSection[]
  /** what's finished in this list, behind a toggle at the end */
  completed?: Task[]
  emptyText?: string
  getMeta?: (task: Task) => string | undefined
  /** a small line under each title, e.g. the task's project */
  getContext?: (task: Task) => string | undefined
  today: Date
  todayKey: string
  /** the Trash: rows offer put back instead of complete */
  trashed?: boolean
  /** tasks can be dragged into a new place */
  reorderable?: boolean
  /** the star on tasks for today (off in Today itself) */
  showTodayStar?: boolean
  /** the task open in place, if any */
  editingId?: string
  /** a new task is being written: at the end of this section (or of the list) */
  newIn?: string
  /** draws the inline editor, for an existing task or a new one */
  renderEditor?: (task?: Task) => ReactNode
  onToggle: (task: Task) => void
  onOpen: (task: Task, focus?: EditorFocus) => void
  onTrash: (task: Task) => void
  onRestore?: (task: Task) => void
  onMove?: (task: Task, target: DropTarget) => void
  /** a task was right-clicked */
  onMenu?: (task: Task) => void
  /** the task whose right-click menu is showing */
  menuTaskId?: string | null
  /** shows an edit button, for projects and areas */
  onEdit?: () => void
  /** the list's badge or icon, shown beside the title */
  icon?: ReactNode
  /** replaces the edit button in the header */
  headerAction?: ReactNode
  /** rendered between the header and the tasks */
  children?: ReactNode
}) {
  const [drag, setDrag] = useState<Drag | null>(null)
  // the list whose finished tasks are showing: this view stays mounted from one list to the next
  const [completedOf, setCompletedOf] = useState<string | null>(null)
  const showingCompleted = completedOf === title
  const empty = sections.every((section) => section.tasks.length === 0)

  // the save is back, so the list is drawn in its new order: the gap goes in the very same commit, and nothing jumps
  if (drag?.landed) {
    const saved = sections.flatMap((section) => section.tasks).find((task) => task.id === drag.task.id)
    if (saved?.order !== drag.task.order) setDrag(null)
  }

  const aim = (next: DropTarget) =>
    setDrag((current) =>
      !current || (current.target.sectionId === next.sectionId && current.target.index === next.index) ? current : { ...current, target: next },
    )

  const startDrag = (event: DragEvent, task: Task) => {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', task.id)
    const section = sections.find((item) => item.tasks.some((other) => other.id === task.id))
    if (!section) return
    const home = { sectionId: section.id, index: section.tasks.findIndex((other) => other.id === task.id) }
    const size = event.currentTarget.getBoundingClientRect().height
    const id = event.timeStamp
    // changing the page during dragstart would end the drag at once. The row's own place then turns into
    // the gap: the same pixels, so nothing moves. Only after that can the gap start to slide
    setTimeout(() => {
      setDrag({ id, task, size, home, target: home, sliding: false, landed: false })
      setTimeout(() => setDrag((current) => (current?.id === id ? { ...current, sliding: true } : current)), SETTLE_MS)
    }, 0)
  }

  // Index among the section's tasks without the dragged one, so it drops straight into place.
  // A row holding the gap is taller, its top half being the gap: that's what keeps the gap from flickering
  const overRow = (event: DragEvent, section: TaskSection, task: Task) => {
    if (!drag) return
    event.preventDefault()
    event.stopPropagation()
    const rect = event.currentTarget.getBoundingClientRect()
    const after = event.clientY > rect.top + rect.height / 2
    const others = section.tasks.filter((item) => item.id !== drag.task.id)
    const at = others.findIndex((item) => item.id === task.id)
    if (at === -1) return
    aim({ sectionId: section.id, index: at + (after ? 1 : 0) })
  }

  const overSection = (event: DragEvent, section: TaskSection, index: number) => {
    if (!drag) return
    event.preventDefault()
    event.stopPropagation()
    aim({ sectionId: section.id, index })
  }

  const drop = (event: DragEvent) => {
    event.preventDefault()
    if (!drag) return
    const { id, task, target, home } = drag
    // in the same place there's nothing to save, and the gap is already its row's own place
    if (target.sectionId === home.sectionId && target.index === home.index) return setDrag(null)
    onMove?.(task, target)
    setDrag({ ...drag, landed: true })
    // if the save never comes back, the list stays as it was
    setTimeout(() => setDrag((current) => (current?.id === id ? null : current)), SAVE_WAIT_MS)
  }

  // let go somewhere else: the gap slides home, where it's the same pixels as the row
  const endDrag = () => {
    if (!drag || drag.landed) return
    const { id, home } = drag
    aim(home)
    setTimeout(() => setDrag((current) => (current?.id === id ? null : current)), SLIDE_MS)
  }

  /** The task the gap sits before in this section; none when it's last, or elsewhere */
  const gapBefore = (section: TaskSection) => {
    if (!drag || drag.target.sectionId !== section.id) return undefined
    return section.tasks.filter((item) => item.id !== drag.task.id)[drag.target.index]?.id
  }

  const gapAtEnd = (section: TaskSection) =>
    drag?.target.sectionId === section.id && drag.target.index >= section.tasks.filter((item) => item.id !== drag.task.id).length

  return (
    <main
      className={`content list-view${drag?.sliding ? ' is-sliding' : ''}`}
      onDragEnd={endDrag}
      onDragOver={(event) => drag && event.preventDefault()}
      onDrop={drop}
    >
      <div className="list-inner">
        <header className="page-header">
          <div className="page-title">
            {icon}
            <div>
              <h1>{title}</h1>
              {subtitle && <p className="page-subtitle">{subtitle}</p>}
            </div>
          </div>
          {headerAction ?? (
            <div className="page-actions">
              {onEdit && (
                <button aria-label={`Edit ${title}`} className="icon-button is-round" onClick={onEdit} title="Edit">
                  <Icon name="more" size={18} />
                </button>
              )}
            </div>
          )}
        </header>

        {children}

        {sections.map((section) => (
          <section
            aria-label={section.title ?? 'Tasks'}
            className={`task-list${section.title !== undefined ? ' has-title' : ''}${section.variant ? ` is-${section.variant}` : ''}`}
            key={section.id}
            onDragOver={reorderable ? (event) => overSection(event, section, section.tasks.length) : undefined}
          >
            {section.title !== undefined && (
              <SectionTitle
                badge={section.badge}
                heading={section.heading}
                variant={section.variant}
                onDragOver={reorderable ? (event) => overSection(event, section, 0) : undefined}
                title={section.title}
              />
            )}
            {section.extra}
            {section.tasks.map((task) =>
              task.id === editingId && renderEditor ? (
                <div key={task.id}>{renderEditor(task)}</div>
              ) : (
              <TaskRow
                carried={drag?.task.id === task.id}
                draggable={reorderable && !editingId}
                gap={gapBefore(section) === task.id ? drag?.size : undefined}
                key={task.id}
                context={getContext?.(task)}
                datePill={section.variant === 'period'}
                menuOpen={task.id === menuTaskId}
                meta={getMeta?.(task)}
                onMenu={onMenu}
                onDragOver={reorderable ? (event) => overRow(event, section, task) : undefined}
                onDragStart={reorderable ? startDrag : undefined}
                onOpen={onOpen}
                onRestore={onRestore}
                onToggle={onToggle}
                onTrash={onTrash}
                task={task}
                today={today}
                showTodayStar={showTodayStar}
                todayKey={todayKey}
                trashed={trashed}
              />
              ),
            )}
            {drag && <div aria-hidden="true" className="drop-gap" style={{ height: gapAtEnd(section) ? drag.size : 0 }} />}
            {newIn === section.id && renderEditor?.()}
          </section>
        ))}

        {newIn !== undefined && !sections.some((section) => section.id === newIn) && renderEditor?.()}

        {completed.length > 0 && (
          <section aria-label="Completed" className="completed-list">
            <button
              aria-expanded={showingCompleted}
              className="completed-toggle"
              onClick={() => setCompletedOf(showingCompleted ? null : title)}
              type="button"
            >
              <Icon name="chevron-right" size={13} strokeWidth={2.2} />
              {showingCompleted ? 'Hide completed' : `Show ${completed.length} completed`}
            </button>
            {showingCompleted &&
              completed.map((task) =>
                task.id === editingId && renderEditor ? (
                  <div key={task.id}>{renderEditor(task)}</div>
                ) : (
                  <TaskRow
                    context={getContext?.(task)}
                    key={task.id}
                    menuOpen={task.id === menuTaskId}
                    meta={getMeta?.(task)}
                    onMenu={onMenu}
                    onOpen={onOpen}
                    onToggle={onToggle}
                    onTrash={onTrash}
                    showTodayStar={showTodayStar}
                    task={task}
                    today={today}
                    todayKey={todayKey}
                  />
                ),
              )}
          </section>
        )}

        {empty && emptyText && newIn === undefined && <p className="empty">{emptyText}</p>}
      </div>
    </main>
  )
}

function SectionTitle({
  title,
  badge,
  heading,
  variant,
  onDragOver,
}: {
  title: string
  badge?: ReactNode
  heading?: TaskSection['heading']
  variant?: TaskSection['variant']
  onDragOver?: (event: DragEvent) => void
}) {
  const [draft, setDraft] = useState(title)

  if (!heading) {
    return (
      <h2 className={`section-title${variant ? ` is-${variant}` : ''}`} onDragOver={onDragOver}>
        {badge}
        {title}
      </h2>
    )
  }

  const save = () => {
    const next = draft.trim()
    if (next && next !== title) heading.onRename(next)
    else setDraft(title)
  }

  return (
    <div className="section-title is-heading" onDragOver={onDragOver}>
      <input
        aria-label="Heading title"
        autoFocus={title === NEW_HEADING}
        onBlur={save}
        onFocus={(event) => title === NEW_HEADING && event.currentTarget.select()}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') {
            setDraft(title)
            event.currentTarget.blur()
          }
        }}
        placeholder="Heading"
        value={draft}
      />
      <button aria-label={`Remove heading ${title}`} className="icon-button" onClick={heading.onDelete} title="Remove heading">
        <Icon name="close" size={14} />
      </button>
    </div>
  )
}
