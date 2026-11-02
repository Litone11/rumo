import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Note } from '@rumo/core/types'
import { Icon } from './Icon'
import { AutoTextarea, NoteEditor, type NoteEditorHandle } from './NoteEditor'
import { actionsNotchStyle } from './WindowControls'

const SAVE_DELAY = 400

/**
 * A note open in the hero: its title and its markdown body. Saves as you type
 * (a moment after you stop) and once more when it closes. Mount it with the
 * note's id as its key: it reads the note once and then owns the text.
 */
export function NoteView({
  note,
  listName,
  onBack,
  onSave,
  onDelete,
}: {
  note: Note
  /** the project or area it belongs to, for the way back */
  listName: string
  onBack: () => void
  onSave: (fields: Partial<Pick<Note, 'title' | 'body'>>) => void
  onDelete: () => void
}) {
  const [title, setTitle] = useState(note.title)
  const editor = useRef<NoteEditorHandle>(null)
  const titleRef = useRef<HTMLTextAreaElement>(null)
  const pending = useRef<Partial<Pick<Note, 'title' | 'body'>>>({})
  const timer = useRef<number | undefined>(undefined)
  const save = useRef(onSave)
  save.current = onSave

  const flush = () => {
    window.clearTimeout(timer.current)
    if (Object.keys(pending.current).length === 0) return
    save.current(pending.current)
    pending.current = {}
  }

  const schedule = (fields: Partial<Pick<Note, 'title' | 'body'>>) => {
    pending.current = { ...pending.current, ...fields }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, SAVE_DELAY)
  }

  // nothing typed is lost: leaving the note, or closing the window, saves what's waiting
  useEffect(() => {
    window.addEventListener('beforeunload', flush)
    return () => {
      window.removeEventListener('beforeunload', flush)
      flush()
    }
  }, [])

  // a new, empty note starts with the caret in its title
  useEffect(() => {
    if (!note.title && !note.body) titleRef.current?.focus()
  }, [])

  const onTitleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' || (event.key === 'ArrowDown' && event.currentTarget.selectionStart === title.length)) {
      event.preventDefault()
      editor.current?.focusStart()
    }
  }

  const confirmDelete = () => {
    if (window.confirm(`Delete “${title.trim() || 'Untitled'}”? This can’t be undone.`)) {
      window.clearTimeout(timer.current)
      pending.current = {}
      onDelete()
    }
  }

  // the note as one .md file: its title as the top heading, then its body
  const body = useRef(note.body)
  const asMarkdown = () => (title.trim() ? `# ${title.trim()}\n\n${body.current}` : body.current).trimEnd() + '\n'

  const api = window.electronAPI
  const canShare = api?.platform === 'darwin'
  const actions = 1 + (api ? 1 : 0) + (canShare ? 1 : 0)

  return (
    <>
    <main className="content list-view note-view" style={actionsNotchStyle(actions)}>
      <div className="list-inner">
        <button className="note-back" onClick={onBack}>
          <Icon name="chevron-left" size={14} strokeWidth={2} />
          {listName}
        </button>
        <header className="page-header">
          <AutoTextarea
            aria-label="Title"
            className="note-title"
            inputRef={(element) => {
              titleRef.current = element
            }}
            onChange={(value) => {
              setTitle(value)
              schedule({ title: value })
            }}
            onKeyDown={onTitleKeyDown}
            placeholder="Untitled"
            value={title}
          />
        </header>

        <NoteEditor
          handle={editor}
          initial={note.body}
          onChange={(markdown) => {
            body.current = markdown
            schedule({ body: markdown })
          }}
        />
      </div>
    </main>

    <div aria-label="Note actions" className="note-actions" role="toolbar">
      {canShare && (
        <button aria-label="Share" onClick={() => api.shareNote(title, asMarkdown())} title="Share as .md">
          <Icon name="share" size={17} />
        </button>
      )}
      {api && (
        <button aria-label="Export as .md" onClick={() => api.exportNote(title, asMarkdown())} title="Export as .md">
          <Icon name="download" size={17} />
        </button>
      )}
      <button aria-label="Delete note" className="is-danger" onClick={confirmDelete} title="Delete note">
        <Icon name="trash" size={17} />
      </button>
    </div>
    </>
  )
}
