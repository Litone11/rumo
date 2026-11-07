import * as db from '@rumo/core/db'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import { NotePage } from '../../components/NotePage'
import { useShared } from '../../library'
import { useSession } from '../../session'
import { colors } from '../../theme'

/** One note, pushed over its list's notes */
export default function NoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const user = useSession()
  const { library, today } = useShared()
  const note = library.notes.find((item) => item.id === id)

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'))

  // a note deleted while open (here or on another device) closes; one just made shows once the cache has it
  const seen = useRef(false)
  const leaving = useRef(false)
  useEffect(() => {
    if (note) seen.current = true
    else if (seen.current && !leaving.current) {
      leaving.current = true
      back()
    }
  }, [note])

  if (!note) return <View style={styles.empty} />

  const project = note.projectId ? library.projectById.get(note.projectId) : undefined
  const area = !project && note.areaId ? library.areaById.get(note.areaId) : undefined

  return (
    <NotePage
      key={note.id}
      listName={project?.title ?? area?.title ?? 'Inbox'}
      note={note}
      today={today}
      onBack={back}
      onDelete={() => {
        leaving.current = true
        db.deleteNote(user.uid, note.id)
        back()
      }}
      onSave={(fields) => db.updateNote(user.uid, note.id, fields)}
    />
  )
}

const styles = StyleSheet.create({
  empty: { flex: 1, backgroundColor: colors.background },
})
