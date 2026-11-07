import * as db from '@rumo/core/db'
import { notesOf } from '@rumo/core/notes'
import type { View as ListView } from '@rumo/core/types'
import { router } from 'expo-router'
import { useEffect, useRef, useState, type ComponentRef } from 'react'
import { Alert, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useShared, type Library } from '../library'
import { openList, openNote } from '../navigation'
import { useSession } from '../session'
import { colors } from '../theme'
import { ListPage } from './ListPage'
import { NotesPage } from './NotesPage'
import { rememberList } from './Sheets'

/** The lists that keep notes: a project, an area, or the Inbox for notes in no list */
const notesListOf = (view: ListView, library: Library): { list: db.NoteList; title: string } | null => {
  if (view === 'inbox') return { list: {}, title: 'Inbox' }
  const project = view.startsWith('project:') ? library.projectById.get(view.slice(8)) : undefined
  if (project) return { list: { projectId: project.id }, title: project.title }
  const area = view.startsWith('area:') ? library.areaById.get(view.slice(5)) : undefined
  if (area) return { list: { areaId: area.id }, title: area.title }
  return null
}

/**
 * One list's to-dos and, for a list with notes, its notes on a second page to
 * the right: swipe left to see them, right to come back (and right again,
 * from the to-dos, back to the lists).
 */
export function ListPager({ view, fresh = false }: { view: ListView; fresh?: boolean }) {
  const user = useSession()
  const { library, today } = useShared()
  const { width } = useWindowDimensions()
  const pager = useRef<ComponentRef<typeof ScrollView>>(null)
  // a horizontal scroll view doesn't stretch its pages down, so each gets its height
  const [height, setHeight] = useState<number>()
  // dragging the + or a to-do mustn't swipe over to the notes
  const [dragging, setDragging] = useState(false)

  useEffect(() => rememberList(view), [view])

  const onBack = () => (router.canGoBack() ? router.back() : router.replace('/'))
  const notes = notesListOf(view, library)

  const showPage = (page: 0 | 1) => pager.current?.scrollTo({ x: page * width, animated: true })

  const newNote = () => {
    if (!notes) return
    const id = db.addNote(user.uid, notes.list, () =>
      Alert.alert('Couldn’t create the note', 'The database refused it. Check that the Firestore rules are deployed.'),
    )
    openNote(id)
  }

  const tasks = (
    <ListPage
      fresh={fresh}
      library={library}
      notes={notes ? { onShow: () => showPage(1) } : undefined}
      onDragging={notes ? setDragging : undefined}
      onBack={onBack}
      onNavigate={openList}
      onOpenNote={(note) => openNote(note.id)}
      today={today}
      uid={user.uid}
      view={view}
    />
  )

  if (!notes) return tasks

  return (
    <ScrollView
      bounces={false}
      horizontal
      keyboardShouldPersistTaps="handled"
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
      pagingEnabled
      ref={pager}
      scrollEnabled={!dragging}
      showsHorizontalScrollIndicator={false}
      style={styles.pager}
    >
      <View style={{ width, height }}>{tasks}</View>
      <View style={{ width, height }}>
        <NotesPage
          current={view}
          library={library}
          listTitle={notes.title}
          notes={notesOf(library.notes, notes.list, {
            project: (id) => library.projectById.has(id),
            area: (id) => library.areaById.has(id),
          })}
          onBack={onBack}
          onNavigate={openList}
          onNewNote={newNote}
          onOpen={(note) => openNote(note.id)}
          onShowTasks={() => showPage(0)}
        />
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  pager: { flex: 1, backgroundColor: colors.background },
})
