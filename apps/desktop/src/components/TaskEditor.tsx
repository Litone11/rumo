import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { useLists } from '@rumo/core/ListsContext'
import { formatRelative, toKey } from '@rumo/core/dates'
import { newId } from '@rumo/core/db'
import { areaColor, INBOX_COLOR } from '@rumo/core/lists'
import { describeRepeat } from '@rumo/core/repeat'
import { isDate, SOMEDAY } from '@rumo/core/tasks'
import type { ChecklistItem, Task, TaskDraft, View } from '@rumo/core/types'
import { Icon } from './Icon'
import { DeadlinePicker } from './pickers/DeadlinePicker'
import { ListPicker, type ListValue } from './pickers/ListPicker'
import { describeWhen, WhenPicker, type WhenValue } from './pickers/WhenPicker'

/** Where a new task starts: the list and date of the view it was created from */
export type TaskDefaults = Pick<TaskDraft, 'projectId' | 'headingId' | 'areaId' | 'when' | 'time'>

type Popover = 'when' | 'deadline' | 'list' | null

/** What an opened task starts on: a picker, or the When picker's repeat section */
export type EditorFocus = Exclude<Popover, null> | 'repeat'

export const draftOf = (task: Task | undefined, defaults: TaskDefaults): TaskDraft => ({
  title: task?.title ?? '',
  notes: task?.notes,
  projectId: task ? task.projectId : defaults.projectId,
  headingId: task ? task.headingId : defaults.headingId,
  areaId: task ? task.areaId : defaults.areaId,
  when: task ? task.when : defaults.when,
  time: task ? task.time : defaults.time,
  duration: task?.duration,
  deadline: task?.deadline,
  checklist: task?.checklist,
  repeat: task?.repeat,
})

/**
 * A task opened in place, in its list: new tasks start here too. Everything is
 * edited where it sits; clicking outside, Enter in the title or Esc saves it.
 */
export function TaskEditor({
  task,
  defaults,
  today,
  view,
  startWith,
  onCommit,
  onTrash,
}: {
  /** the task being edited; none to create one */
  task?: Task
  defaults: TaskDefaults
  today: Date
  /** the page it's open on: on its own list's page, there's no need to say which list it's in */
  view: View
  /** a picker to open straight away (e.g. from a row's When shortcut) */
  startWith?: EditorFocus
  /** saves (or, for a new task with no title, drops) and closes */
  onCommit: (draft: TaskDraft | null) => void
  onTrash?: () => void
}) {
  const { projectById, areaById } = useLists()
  const [draft, setDraft] = useState(() => draftOf(task, defaults))
  const [popover, setPopover] = useState<Popover>(startWith === 'repeat' ? 'when' : (startWith ?? null))
  const rootRef = useRef<HTMLDivElement>(null)
  const focusStep = useRef<string | null>(null)
  // the outside-click listener is set up once, so it reads the latest values through refs
  const draftRef = useRef(draft)
  draftRef.current = draft
  const onCommitRef = useRef(onCommit)
  onCommitRef.current = onCommit

  const update = (changes: Partial<TaskDraft>) => setDraft((current) => ({ ...current, ...changes }))

  const commit = () => {
    const current = draftRef.current
    const title = current.title.trim()
    if (!title) return onCommitRef.current(null)
    const steps = (current.checklist ?? []).map((step) => ({ ...step, title: step.title.trim() })).filter((step) => step.title)
    const dated = isDate(current.when)
    onCommitRef.current({
      ...current,
      title,
      notes: current.notes?.trim() || undefined,
      checklist: steps.length ? steps : undefined,
      // a time, a duration and a repeat only make sense on a day
      time: dated ? current.time : undefined,
      duration: dated && current.time ? current.duration : undefined,
      repeat: dated ? current.repeat : undefined,
    })
  }

  // Clicking anywhere outside the card saves and closes it
  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) commit()
    }
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [])

  const onCardKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      if (popover) setPopover(null)
      else commit()
    }
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      commit()
    }
  }

  // ─── Checklist ───────────────────────────────────────────

  const steps = draft.checklist ?? []
  const setSteps = (next: ChecklistItem[]) => update({ checklist: next })

  const addStepAfter = (id?: string) => {
    const step = { id: newId(), title: '', done: false }
    focusStep.current = step.id
    const index = id ? steps.findIndex((item) => item.id === id) + 1 : steps.length
    setSteps([...steps.slice(0, index), step, ...steps.slice(index)])
  }

  const onStepKey = (event: KeyboardEvent<HTMLInputElement>, step: ChecklistItem) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      addStepAfter(step.id)
    } else if (event.key === 'Backspace' && !step.title) {
      event.preventDefault()
      setSteps(steps.filter((item) => item.id !== step.id))
    }
  }

  // ─── What's set, shown as chips ──────────────────────────

  const whenValue: WhenValue = { when: draft.when, time: draft.time, duration: draft.duration, repeat: draft.repeat }
  const project = draft.projectId ? projectById.get(draft.projectId) : undefined
  const area = draft.areaId ? areaById.get(draft.areaId) : undefined
  const list = project ?? area
  const listView = project ? `project:${project.id}` : area ? `area:${area.id}` : undefined
  const checkColor = project?.color ?? (area ? areaColor(area) : INBOX_COLOR)
  const isToday = draft.when === toKey(today)

  const toggle = (which: Exclude<Popover, null>) => setPopover((current) => (current === which ? null : which))

  return (
    <div
      className="task-editor"
      onKeyDown={onCardKey}
      onMouseDown={(event) => {
        // a click in the card but outside an open popover closes the popover
        if (popover && !(event.target as HTMLElement).closest('.popover, .editor-tools, .editor-chips')) setPopover(null)
      }}
      ref={rootRef}
      style={{ '--area': checkColor } as CSSProperties}
    >
      <div className="editor-line">
        <span aria-hidden="true" className="editor-check" />
        <input
          aria-label="Task title"
          autoFocus
          className="editor-title"
          onChange={(event) => update({ title: event.target.value })}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) {
              event.preventDefault()
              commit()
            }
          }}
          placeholder="New task"
          value={draft.title}
        />
      </div>

      <textarea
        aria-label="Notes"
        className="editor-notes"
        onChange={(event) => update({ notes: event.target.value })}
        placeholder="Notes"
        ref={(area) => {
          // grow with the text
          if (area) {
            area.style.height = '0'
            area.style.height = `${area.scrollHeight}px`
          }
        }}
        rows={1}
        value={draft.notes ?? ''}
      />

      {steps.length > 0 && (
        <ul aria-label="Checklist" className="editor-checklist">
          {steps.map((step) => (
            <li className={step.done ? 'is-done' : ''} key={step.id}>
              <button
                aria-label={step.done ? 'Untick step' : 'Tick step'}
                className="checklist-box"
                onClick={() => setSteps(steps.map((item) => (item.id === step.id ? { ...item, done: !item.done } : item)))}
                type="button"
              >
                {step.done && <Icon name="check" size={9} strokeWidth={3.4} />}
              </button>
              <input
                aria-label="Step"
                onChange={(event) =>
                  setSteps(steps.map((item) => (item.id === step.id ? { ...item, title: event.target.value } : item)))
                }
                onKeyDown={(event) => onStepKey(event, step)}
                placeholder="Step"
                ref={(input) => {
                  if (input && focusStep.current === step.id) {
                    input.focus()
                    focusStep.current = null
                  }
                }}
                value={step.title}
              />
            </li>
          ))}
          <li className="is-new">
            <button aria-label="Add step" className="checklist-box is-new" onClick={() => addStepAfter()} type="button" />
            <button className="editor-new-step" onClick={() => addStepAfter()} type="button">
              New step
            </button>
          </li>
        </ul>
      )}

      <div className="editor-bar">
        <div className="editor-chips">
          {draft.when && (
            <span className={`editor-chip${isToday ? ' is-today' : ''}`}>
              <button onClick={() => toggle('when')} type="button">
                <Icon name={draft.when === SOMEDAY ? 'box' : isToday ? 'star' : 'calendar'} size={12} strokeWidth={2} />
                {describeWhen(whenValue, today)}
                {draft.repeat && (
                  <span className="editor-chip-extra" title={describeRepeat(draft.repeat)}>
                    <Icon name="repeat" size={11} strokeWidth={2} />
                  </span>
                )}
              </button>
              <button
                aria-label="Clear date"
                className="editor-chip-clear"
                onClick={() => update({ when: undefined, time: undefined, duration: undefined, repeat: undefined })}
                type="button"
              >
                <Icon name="close" size={10} strokeWidth={2.6} />
              </button>
            </span>
          )}
          {draft.deadline && (
            <span className="editor-chip is-deadline">
              <button onClick={() => toggle('deadline')} type="button">
                <Icon name="flag" size={12} strokeWidth={2} />
                Due {formatRelative(draft.deadline, today)}
              </button>
              <button aria-label="Remove deadline" className="editor-chip-clear" onClick={() => update({ deadline: undefined })} type="button">
                <Icon name="close" size={10} strokeWidth={2.6} />
              </button>
            </span>
          )}
          {list && listView !== view && (
            <button className="editor-chip is-list" onClick={() => toggle('list')} type="button">
              {list.emoji && <span>{list.emoji}</span>}
              {list.title}
            </button>
          )}
        </div>

        <div className="editor-tools">
          <button aria-expanded={popover === 'when'} aria-label="When" onClick={() => toggle('when')} title="When" type="button">
            <Icon name="calendar" size={16} />
          </button>
          <button aria-label="Add step" onClick={() => addStepAfter()} title="Checklist" type="button">
            <Icon name="checklist" size={16} />
          </button>
          <button
            aria-expanded={popover === 'deadline'}
            aria-label="Deadline"
            className={draft.deadline ? 'is-set' : ''}
            onClick={() => toggle('deadline')}
            title="Deadline"
            type="button"
          >
            <Icon name="flag" size={16} />
          </button>
          <button aria-expanded={popover === 'list'} aria-label="Move to list" onClick={() => toggle('list')} title="Move" type="button">
            <Icon name="upcoming" size={16} />
          </button>
          {onTrash && (
            <button aria-label="Delete task" onClick={onTrash} title="Delete" type="button">
              <Icon name="trash" size={16} />
            </button>
          )}
        </div>

        {popover === 'when' && (
          <WhenPicker
            onChange={(value) => update({ when: value.when, time: value.time, duration: value.duration, repeat: value.repeat })}
            onClose={() => setPopover(null)}
            startOnRepeat={startWith === 'repeat'}
            today={today}
            value={whenValue}
          />
        )}
        {popover === 'deadline' && (
          <DeadlinePicker onChange={(deadline) => update({ deadline })} onClose={() => setPopover(null)} today={today} value={draft.deadline} />
        )}
        {popover === 'list' && (
          <ListPicker
            onChange={(value: ListValue) => update({ projectId: value.projectId, headingId: value.headingId, areaId: value.areaId })}
            onClose={() => setPopover(null)}
            value={{ projectId: draft.projectId, headingId: draft.headingId, areaId: draft.areaId }}
          />
        )}
      </div>
    </div>
  )
}
