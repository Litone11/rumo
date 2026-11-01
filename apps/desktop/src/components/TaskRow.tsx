import type { CSSProperties, DragEvent } from 'react'
import { useLists } from '@rumo/core/ListsContext'
import { fromKey } from '@rumo/core/dates'
import { describeRepeat } from '@rumo/core/repeat'
import type { Task } from '@rumo/core/types'
import { Icon } from './Icon'

const pillFormat = new Intl.DateTimeFormat('en-GB', { month: 'short', day: 'numeric' })

/** "Due today", "Due tomorrow", "3 days left", "2 days late" */
const deadlineLabel = (deadline: string, today: Date) => {
  const days = Math.round((fromKey(deadline).getTime() - today.getTime()) / 86_400_000)
  if (days === 0) return 'Due today'
  if (days === 1) return 'Due tomorrow'
  if (days > 1) return `${days} days left`
  return days === -1 ? '1 day late' : `${-days} days late`
}

/** A ring that fills as checklist steps get ticked */
function StepsRing({ done, total }: { done: number; total: number }) {
  const circumference = 2 * Math.PI * 6
  return (
    <svg aria-hidden="true" height="13" viewBox="0 0 16 16" width="13">
      <circle cx="8" cy="8" fill="none" r="6" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.8" />
      <circle
        cx="8"
        cy="8"
        fill="none"
        r="6"
        stroke="currentColor"
        strokeDasharray={`${circumference * (done / total)} ${circumference}`}
        strokeLinecap="round"
        strokeWidth="1.8"
        transform="rotate(-90 8 8)"
      />
    </svg>
  )
}

export function TaskRow({
  task,
  meta,
  context,
  datePill = false,
  today,
  todayKey,
  trashed = false,
  showTodayStar = true,
  draggable = false,
  dropEdge,
  onToggle,
  onOpen,
  onTrash,
  onRestore,
  onDragStart,
  onDragOver,
}: {
  task: Task
  /** extra context, e.g. the date in Anytime or the list in Today */
  meta?: string
  /** a small line under the title, e.g. the task's project */
  context?: string
  /** a date pill before the title, as in Upcoming's months */
  datePill?: boolean
  today: Date
  todayKey: string
  /** shown in the Trash: a restore button instead of the checkbox */
  trashed?: boolean
  /** the star that marks tasks for today (off in Today itself) */
  showTodayStar?: boolean
  draggable?: boolean
  /** where a dragged task would land relative to this row */
  dropEdge?: 'before' | 'after'
  onToggle: (task: Task) => void
  /** opens the task in place; 'when' opens its date picker straight away */
  onOpen: (task: Task, focus?: 'when') => void
  onTrash: (task: Task) => void
  onRestore?: (task: Task) => void
  onDragStart?: (event: DragEvent, task: Task) => void
  onDragOver?: (event: DragEvent, task: Task) => void
}) {
  const { colorOf } = useLists()
  const steps = task.checklist ?? []
  const stepsDone = steps.filter((step) => step.done).length
  const open = !task.completed
  const deadlineDays = task.deadline ? Math.round((fromKey(task.deadline).getTime() - today.getTime()) / 86_400_000) : 0

  return (
    <div
      className={`task-row${task.completed ? ' is-done' : ''}${dropEdge ? ` drop-${dropEdge}` : ''}`}
      draggable={draggable}
      onDragOver={onDragOver && ((event) => onDragOver(event, task))}
      onDragStart={onDragStart && ((event) => onDragStart(event, task))}
      style={{ '--area': colorOf(task) } as CSSProperties}
    >
      {trashed ? (
        <button aria-label="Put back" className="task-check is-restore" onClick={() => onRestore?.(task)} title="Put back">
          <Icon name="restore" size={15} />
        </button>
      ) : (
        <button
          aria-label={task.completed ? 'Reopen task' : 'Complete task'}
          className="task-check"
          onClick={() => onToggle(task)}
        >
          <span>{task.completed && <Icon name="check" size={12} strokeWidth={3} />}</span>
        </button>
      )}

      <div className="task-body">
        <div className="task-line">
          {showTodayStar && open && task.when === todayKey && (
            <span aria-label="Today" className="task-star" role="img">
              <Icon name="star" size={13} />
            </span>
          )}
          {datePill && task.when && <span className="task-date-pill">{pillFormat.format(fromKey(task.when))}</span>}
          <button className="task-title" onClick={() => onOpen(task)} type="button">
            {task.title}
            {context && <small className="task-context">{context}</small>}
          </button>

          <span className="task-metas">
            {steps.length > 0 && (
              <span className="task-meta" title={`${stepsDone} of ${steps.length} steps done`}>
                <StepsRing done={stepsDone} total={steps.length} />
                {stepsDone}/{steps.length}
              </span>
            )}
            {task.notes && (
              <span aria-label="Has notes" className="task-meta" role="img" title="Notes">
                <Icon name="notes" size={13} />
              </span>
            )}
            {task.repeat && (
              <span aria-label={describeRepeat(task.repeat)} className="task-meta" role="img" title={describeRepeat(task.repeat)}>
                <Icon name="repeat" size={13} />
              </span>
            )}
            {meta && <span className="task-meta">{meta}</span>}
            {task.time && <time className="task-meta">{task.time}</time>}
            {task.deadline && open && (
              <span className={`task-deadline${deadlineDays < 0 ? ' is-late' : deadlineDays <= 1 ? ' is-soon' : ''}`}>
                <Icon name="flag" size={11} strokeWidth={2} />
                {deadlineLabel(task.deadline, today)}
              </span>
            )}
          </span>

          {!trashed && (
            <span className="task-actions">
              <button aria-label="When" className="icon-button" onClick={() => onOpen(task, 'when')} title="When">
                <Icon name="calendar" size={15} />
              </button>
              <button aria-label="Delete task" className="icon-button" onClick={() => onTrash(task)} title="Delete">
                <Icon name="trash" size={15} />
              </button>
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
