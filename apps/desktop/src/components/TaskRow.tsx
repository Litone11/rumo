import { useEffect, useRef, useState, type CSSProperties, type DragEvent } from 'react'
import { useLists } from '@rumo/core/ListsContext'
import { fromKey } from '@rumo/core/dates'
import { describeRepeat } from '@rumo/core/repeat'
import type { Task } from '@rumo/core/types'
import { Icon } from './Icon'
import type { EditorFocus } from './TaskEditor'

const pillFormat = new Intl.DateTimeFormat('en-GB', { month: 'short', day: 'numeric' })

// ticked, a row shows it's done for this long, while it can still be unticked, and then folds away
const TICK_HOLD_MS = 550
const FOLD_MS = 240
// if the save never takes it off the list, it comes back
const SAVE_WAIT_MS = 2000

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
  carried = false,
  gap,
  menuOpen = false,
  onToggle,
  onOpen,
  onTrash,
  onRestore,
  onMenu,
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
  /** it's the row being dragged: its own place closes up */
  carried?: boolean
  /** a dragged row would land just before this one: this much room opens above it */
  gap?: number
  /** its right-click menu is showing */
  menuOpen?: boolean
  onToggle: (task: Task) => void
  /** opens the task in place; a focus opens that picker straight away */
  onOpen: (task: Task, focus?: EditorFocus) => void
  onTrash: (task: Task) => void
  onRestore?: (task: Task) => void
  /** right-clicked */
  onMenu?: (task: Task) => void
  onDragStart?: (event: DragEvent, task: Task) => void
  onDragOver?: (event: DragEvent, task: Task) => void
}) {
  const { colorOf } = useLists()

  // Ticked, it's done at once on screen, but only saved once it has folded away: until then it can be
  // unticked, and the list doesn't redraw under the animation. Leaving the page saves it straight away
  const [ticked, setTicked] = useState(false)
  const rowRef = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const unsaved = useRef(false)
  const folding = useRef<Animation | null>(null)
  const latest = useRef({ onToggle, task })
  useEffect(() => {
    latest.current = { onToggle, task }
  })

  const save = () => {
    if (!unsaved.current) return
    unsaved.current = false
    window.clearTimeout(timer.current)
    latest.current.onToggle(latest.current.task)
    timer.current = window.setTimeout(() => {
      folding.current?.cancel()
      folding.current = null
      setTicked(false)
    }, SAVE_WAIT_MS)
  }
  const saveRef = useRef(save)
  useEffect(() => {
    saveRef.current = save
  })
  useEffect(
    () => () => {
      window.clearTimeout(timer.current)
      saveRef.current()
      window.clearTimeout(timer.current)
    },
    [],
  )

  const tick = () => {
    if (task.completed) return onToggle(task)
    if (folding.current) return
    if (ticked) {
      window.clearTimeout(timer.current)
      unsaved.current = false
      setTicked(false)
      return
    }
    unsaved.current = true
    setTicked(true)
    timer.current = window.setTimeout(() => {
      const row = rowRef.current
      if (!row) return save()
      const { height } = row.getBoundingClientRect()
      const fold = row.animate(
        [
          { height: `${height}px`, opacity: 0.45, overflow: 'hidden' },
          { height: '0px', paddingTop: '0px', opacity: 0, overflow: 'hidden' },
        ],
        { duration: FOLD_MS, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' },
      )
      folding.current = fold
      fold.onfinish = save
      // a window in the background may never finish the animation
      timer.current = window.setTimeout(save, FOLD_MS + 150)
    }, TICK_HOLD_MS)
  }

  const done = task.completed || ticked
  const steps = task.checklist ?? []
  const stepsDone = steps.filter((step) => step.done).length
  const open = !task.completed
  const deadlineDays = task.deadline ? Math.round((fromKey(task.deadline).getTime() - today.getTime()) / 86_400_000) : 0

  return (
    <div
      className={`task-row${done ? ' is-done' : ''}${ticked ? ' is-ticked' : ''}${carried ? ' is-carried' : ''}${menuOpen ? ' is-menu' : ''}`}
      draggable={draggable}
      // anywhere on the row opens it, but for what's a control of its own
      onClick={(event) => {
        if (!(event.target as HTMLElement).closest('button, a, input, textarea, label')) onOpen(task)
      }}
      ref={rowRef}
      onContextMenu={(event) => {
        event.preventDefault()
        onMenu?.(task)
      }}
      onDragOver={onDragOver && ((event) => onDragOver(event, task))}
      onDragStart={onDragStart && ((event) => onDragStart(event, task))}
      style={{ '--area': colorOf(task), ...(gap ? { paddingTop: `calc(6px + ${gap}px)` } : {}) } as CSSProperties}
    >
      {trashed ? (
        <button aria-label="Put back" className="task-check is-restore" onClick={() => onRestore?.(task)} title="Put back">
          <Icon name="restore" size={15} />
        </button>
      ) : (
        <button
          aria-label={task.completed ? 'Reopen task' : 'Complete task'}
          className="task-check"
          onClick={tick}
        >
          <span>{done && <Icon name="check" size={12} strokeWidth={3} />}</span>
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
