import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useLists } from '@rumo/core/ListsContext'
import { areaColor, INBOX_COLOR, PROJECT_COLORS } from '@rumo/core/lists'
import type { Area, AreaDraft, Project, ProjectDraft } from '@rumo/core/types'
import { EmojiPicker } from './EmojiPicker'
import { Icon } from './Icon'
import { ListIcon } from './ListIcon'
import { AreaPicker } from './pickers/AreaPicker'

/** What the editor is open for: a new or existing project or area */
export type ListEditing =
  | { kind: 'project'; project?: Project; areaId?: string; color: string }
  | { kind: 'area'; area?: Area; color: string }

// typing settles for this long before an existing list is saved
const SAVE_DELAY = 400

/**
 * Edits a project or area with no Save button: an existing one saves as you
 * change it, a new one is created when the editor closes with a name.
 * Clicking outside, Esc or Enter in the name closes it.
 */
export function ListEditor({
  editing,
  taskCount,
  onClose,
  onSaveProject,
  onSaveArea,
  onDelete,
  onComplete,
}: {
  editing: ListEditing
  /** tasks in the project being edited, for the delete warning */
  taskCount: number
  onClose: () => void
  onSaveProject: (draft: ProjectDraft) => void
  onSaveArea: (draft: AreaDraft) => void
  onDelete: () => void
  /** projects: mark done (or reopen) */
  onComplete: () => void
}) {
  const { areaById } = useLists()
  const isProject = editing.kind === 'project'
  const existing = isProject ? editing.project : editing.area
  const [title, setTitle] = useState(existing?.title ?? '')
  const [emoji, setEmoji] = useState(existing?.emoji)
  const [color, setColor] = useState(
    isProject ? (editing.project?.color ?? editing.color) : editing.area ? areaColor(editing.area) : editing.color,
  )
  const [notes, setNotes] = useState(isProject ? (editing.project?.notes ?? '') : '')
  const [areaId, setAreaId] = useState(isProject ? (editing.project?.areaId ?? editing.areaId) : undefined)
  const [areaOpen, setAreaOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)

  const draft = () =>
    isProject
      ? { title: title.trim(), notes: notes.trim() || undefined, areaId, color, emoji }
      : { title: title.trim(), color, emoji }

  const save = (value: ReturnType<typeof draft>) => {
    if (!value.title) return
    if (isProject) onSaveProject(value as ProjectDraft)
    else onSaveArea(value as AreaDraft)
  }

  // Existing lists save a moment after each change; nothing to press
  const lastSaved = useRef(JSON.stringify(draft()))
  const current = JSON.stringify(draft())
  useEffect(() => {
    if (!existing || current === lastSaved.current) return
    const timer = window.setTimeout(() => {
      lastSaved.current = current
      save(JSON.parse(current))
    }, SAVE_DELAY)
    return () => window.clearTimeout(timer)
    // save is rebuilt each render; the serialised draft is what drives this
  }, [current, existing])

  /** Saves anything still pending (or creates the new list), then closes */
  const close = () => {
    if (current !== lastSaved.current || !existing) save(JSON.parse(current))
    onClose()
  }

  const noun = isProject ? 'project' : 'area'
  const area = areaId ? areaById.get(areaId) : undefined

  return (
    <div className="modal-backdrop" onMouseDown={close}>
      <div
        aria-label={existing ? `Edit ${noun}` : `New ${noun}`}
        aria-modal="true"
        className="sheet"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            if (areaOpen) setAreaOpen(false)
            else close()
          }
        }}
        onMouseDown={(event) => {
          event.stopPropagation()
          if (areaOpen && !(event.target as HTMLElement).closest('.area-field')) setAreaOpen(false)
        }}
        role="dialog"
        style={{ '--list': color } as CSSProperties}
      >
        <button aria-label="Close" className="sheet-close icon-button" onClick={close} type="button">
          <Icon name="close" size={15} />
        </button>

        <div className="sheet-head">
          <EmojiPicker color={color} onChange={setEmoji} value={emoji} />
          <div className="sheet-titles">
            <span className="sheet-kicker">{existing ? (isProject ? 'Project' : 'Area') : `New ${noun}`}</span>
            <input
              aria-label={`${noun} name`}
              autoFocus
              className="sheet-title"
              onChange={(event) => setTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  close()
                }
              }}
              placeholder={isProject ? 'Project name' : 'Area name'}
              value={title}
            />
          </div>
        </div>

        {isProject && (
          <textarea
            aria-label="Notes"
            className="sheet-notes"
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Notes"
            ref={(element) => {
              // grow with the text
              if (element) {
                element.style.height = '0'
                element.style.height = `${element.scrollHeight}px`
              }
            }}
            rows={1}
            value={notes}
          />
        )}

        <dl className="sheet-fields">
          {isProject && (
            <div className="sheet-field area-field">
              <dt>Area</dt>
              <dd>
                <button
                  aria-expanded={areaOpen}
                  className="field-button"
                  onClick={() => setAreaOpen(!areaOpen)}
                  style={{ '--list': area ? areaColor(area) : INBOX_COLOR } as CSSProperties}
                  type="button"
                >
                  {area ? (
                    <>
                      <ListIcon color={areaColor(area)} emoji={area.emoji} kind="area" />
                      <span>{area.title}</span>
                    </>
                  ) : (
                    <span className="is-empty">No area</span>
                  )}
                  <Icon name="chevron-right" size={12} strokeWidth={2.2} />
                </button>
                {areaOpen && <AreaPicker onChange={setAreaId} onClose={() => setAreaOpen(false)} value={areaId} />}
              </dd>
            </div>
          )}

          <div className="sheet-field">
            <dt>Colour</dt>
            <dd>
              <div aria-label="Colour" className="swatches" role="radiogroup">
                {PROJECT_COLORS.map((swatch) => (
                  <button
                    aria-checked={color === swatch}
                    aria-label={`Colour ${swatch}`}
                    className="swatch"
                    key={swatch}
                    onClick={() => setColor(swatch)}
                    role="radio"
                    style={{ background: swatch }}
                    type="button"
                  />
                ))}
              </div>
            </dd>
          </div>
        </dl>

        {existing && (
          <div className="sheet-footer">
            {confirming ? (
              <div className="confirm" role="alert">
                <span>
                  {isProject
                    ? `Delete this project${taskCount ? ` and move its ${taskCount} task${taskCount === 1 ? '' : 's'} to the Trash` : ''}?`
                    : 'Delete this area? Its projects and tasks are kept.'}
                </span>
                <button className="danger-button" onClick={onDelete} type="button">
                  Delete
                </button>
                <button className="pill-button" onClick={() => setConfirming(false)} type="button">
                  Cancel
                </button>
              </div>
            ) : (
              <>
                <button className="pill-button is-danger" onClick={() => setConfirming(true)} type="button">
                  <Icon name="trash" size={14} /> Delete {noun}
                </button>
                {isProject && (
                  <button className="pill-button" onClick={onComplete} type="button">
                    <Icon name="check" size={14} strokeWidth={2.2} />
                    {editing.project?.completedAt ? 'Reopen project' : 'Complete project'}
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
