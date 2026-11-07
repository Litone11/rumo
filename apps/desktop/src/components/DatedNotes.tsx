import { formatRelative } from '@rumo/core/dates'
import { noteName } from '@rumo/core/notes'
import type { Note } from '@rumo/core/types'
import { Icon } from './Icon'

/** The notes for a day, among its to-dos: click one to open it. In a month or year, each says its date */
export function DatedNotes({
  notes,
  today,
  showDate = false,
  onOpen,
}: {
  notes: Note[]
  today: Date
  showDate?: boolean
  onOpen: (note: Note) => void
}) {
  return (
    <>
      {notes.map((note) => (
        <button className="dated-note" key={note.id} onClick={() => onOpen(note)} type="button">
          <Icon name="notes" size={18} />
          <span>{noteName(note)}</span>
          {showDate && note.when && <small>{formatRelative(note.when, today)}</small>}
        </button>
      ))}
    </>
  )
}
