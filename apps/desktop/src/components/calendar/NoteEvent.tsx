import { useLists } from '@rumo/core/ListsContext'
import { noteName } from '@rumo/core/notes'
import type { Note } from '@rumo/core/types'
import type { CSSProperties } from 'react'
import { Icon } from '../Icon'

/** A note on its day in the calendar, in its list's colour */
export function NoteEvent({ note, onOpen }: { note: Note; onOpen: (note: Note) => void }) {
  const { colorOf } = useLists()
  return (
    <button
      className="day-event is-note"
      onClick={(event) => {
        event.stopPropagation()
        onOpen(note)
      }}
      style={{ '--area': colorOf(note) } as CSSProperties}
      title={`Note: ${noteName(note)}`}
      type="button"
    >
      <Icon name="notes" size={11} strokeWidth={2.2} />
      <span>{noteName(note)}</span>
    </button>
  )
}
