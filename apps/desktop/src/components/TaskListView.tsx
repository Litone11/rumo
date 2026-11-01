import { useState, type DragEvent, type ReactNode } from 'react'
import type { Task } from '@rumo/core/types'
import { Icon } from './Icon'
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
}

/** Where a dragged task should go: a section, and its index in that section's (other) tasks */
export type DropTarget = { sectionId: string; index: number }

export function TaskListView({
  title,
  subtitle,
  sections,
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
  onEdit,
  icon,
  headerAction,
  children,
}: {
  title: string
  subtitle?: string
  sections: TaskSection[]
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
  onOpen: (task: Task, focus?: 'when') => void
  onTrash: (task: Task) => void
  onRestore?: (task: Task) => void
  onMove?: (task: Task, target: DropTarget) => void
  /** shows an edit button, for projects and areas */
  onEdit?: () => void
  /** the list's badge or icon, shown beside the title */
  icon?: ReactNode
  /** replaces the edit button in the header */
  headerAction?: ReactNode
  /** rendered between the header and the tasks */
  children?: ReactNode
}) {
  const [dragging, setDragging] = useState<Task | null>(null)
  const [target, setTarget] = useState<DropTarget | null>(null)
  const empty = sections.every((section) => section.tasks.length === 0)

  const startDrag = (event: DragEvent, task: Task) => {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', task.id)
    setDragging(task)
  }

  // Index among the section's tasks without the dragged one, so it drops straight into place
  const overRow = (event: DragEvent, section: TaskSection, task: Task) => {
    if (!dragging) return
    event.preventDefault()
    event.stopPropagation()
    const rect = event.currentTarget.getBoundingClientRect()
    const after = event.clientY > rect.top + rect.height / 2
    const others = section.tasks.filter((item) => item.id !== dragging.id)
    const at = others.findIndex((item) => item.id === task.id)
    if (at === -1) return
    setTarget({ sectionId: section.id, index: at + (after ? 1 : 0) })
  }

  const overSection = (event: DragEvent, section: TaskSection, index: number) => {
    if (!dragging) return
    event.preventDefault()
    event.stopPropagation()
    setTarget({ sectionId: section.id, index })
  }

  const drop = (event: DragEvent) => {
    event.preventDefault()
    if (dragging && target) onMove?.(dragging, target)
    setDragging(null)
    setTarget(null)
  }

  const endDrag = () => {
    setDragging(null)
    setTarget(null)
  }

  // The row the drop line is drawn on, and on which side
  const edgeFor = (section: TaskSection, task: Task): 'before' | 'after' | undefined => {
    if (!dragging || !target || target.sectionId !== section.id || task.id === dragging.id) return undefined
    const others = section.tasks.filter((item) => item.id !== dragging.id)
    const at = others.findIndex((item) => item.id === task.id)
    if (target.index === at) return 'before'
    if (target.index === others.length && at === others.length - 1) return 'after'
    return undefined
  }

  const emptyTarget = (section: TaskSection) =>
    dragging &&
    target?.sectionId === section.id &&
    section.tasks.every((task) => task.id === dragging.id)

  return (
    <main className="content list-view" onDragEnd={endDrag} onDragOver={(event) => dragging && event.preventDefault()} onDrop={drop}>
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
            {section.tasks.map((task) =>
              task.id === editingId && renderEditor ? (
                <div key={task.id}>{renderEditor(task)}</div>
              ) : (
              <TaskRow
                draggable={reorderable && !editingId}
                dropEdge={edgeFor(section, task)}
                key={task.id}
                context={getContext?.(task)}
                datePill={section.variant === 'period'}
                meta={getMeta?.(task)}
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
            {newIn === section.id && renderEditor?.()}
            {emptyTarget(section) && <div aria-hidden="true" className="drop-line" />}
          </section>
        ))}

        {newIn !== undefined && !sections.some((section) => section.id === newIn) && renderEditor?.()}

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
