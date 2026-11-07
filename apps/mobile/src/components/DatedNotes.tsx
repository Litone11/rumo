import { formatRelative } from '@rumo/core/dates'
import { noteName } from '@rumo/core/notes'
import type { Note } from '@rumo/core/types'
import { Pressable, StyleSheet, View } from 'react-native'
import type { Library } from '../library'
import { colors } from '../theme'
import { Icon } from './Icons'
import { Text } from './Text'

/** The notes for a day, among its to-dos: tap one to open it. In a month or year, each says its date */
export function DatedNotes({
  notes,
  library,
  today,
  showDate = false,
  onOpen,
}: {
  notes: Note[]
  library: Library
  today: Date
  showDate?: boolean
  onOpen: (note: Note) => void
}) {
  const listOf = (note: Note) =>
    (note.projectId ? library.projectById.get(note.projectId)?.title : undefined) ?? (note.areaId ? library.areaById.get(note.areaId)?.title : undefined)

  return (
    <View>
      {notes.map((note) => {
        const detail = [showDate && note.when ? formatRelative(note.when, today) : undefined, listOf(note)].filter(Boolean).join(' · ')
        return (
          <Pressable
            accessibilityLabel={`Note: ${noteName(note)}`}
            key={note.id}
            onPress={() => onOpen(note)}
            role="button"
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <Icon color={colors.muted} name="notes" size={20} />
            <View style={styles.body}>
              <Text numberOfLines={1} style={styles.title}>
                {noteName(note)}
              </Text>
              {detail ? (
                <Text numberOfLines={1} style={styles.detail}>
                  {detail}
                </Text>
              ) : null}
            </View>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingHorizontal: 22 },
  body: { flex: 1, minWidth: 0, gap: 2 },
  title: { color: colors.text, fontSize: 18 },
  detail: { color: colors.muted, fontSize: 14 },
  pressed: { opacity: 0.6 },
})
