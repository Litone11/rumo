import { notePreview, parseInline } from '@rumo/core/notes'
import type { Note, View as ListView } from '@rumo/core/types'
import { useRef, useState } from 'react'
import { FlatList, Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors, radius } from '../theme'
import { Icon } from './Icons'
import { NavBar } from './NavBar'
import { RoundButton } from './RoundButton'
import { Text, TextInput, type TextField } from './Text'

const dayName = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

const edited = (iso: string | undefined) => {
  if (!iso) return ''
  const date = new Date(iso)
  const today = new Date()
  if (date.toDateString() === today.toDateString()) return 'Today'
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return dayName.format(date)
}

/** The body's first line as plain text, under the title */
const preview = (note: Note) => {
  const line = notePreview(note.body)
  return parseInline(line === note.title.trim() ? '' : line)
    .map((part) => part.text)
    .join('')
}

/**
 * A list's notes, the page to the right of its to-dos: swipe left from the
 * to-dos to get here, right to go back. A tap opens a note full screen.
 */
export function NotesPage({
  listTitle,
  notes,
  onBack,
  onShowTasks,
  onOpen,
  onNewNote,
  onNewTask,
  onNavigate,
}: {
  /** the project's or area's name (or Inbox), above "Notes" */
  listTitle: string
  notes: Note[]
  onBack: () => void
  onShowTasks: () => void
  onOpen: (note: Note) => void
  onNewNote: () => void
  onNewTask: () => void
  onNavigate: (view: ListView) => void
}) {
  const insets = useSafeAreaInsets()
  const [query, setQuery] = useState('')
  const search = useRef<TextField>(null)

  const q = query.trim().toLowerCase()
  const shown = q ? notes.filter((note) => `${note.title}\n${note.body}`.toLowerCase().includes(q)) : notes

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.bar}>
        <RoundButton label="Lists" onPress={onBack}>
          <Icon color={colors.text} name="chevron-left" size={24} strokeWidth={2.4} />
        </RoundButton>
        <RoundButton label="To-Dos" onPress={onShowTasks}>
          <Icon color={colors.text} name="checklist" size={22} strokeWidth={2} />
        </RoundButton>
      </View>

      <FlatList
        ListEmptyComponent={
          <Text style={styles.empty}>{q ? 'No matches.' : 'No notes yet. The note + below starts one.'}</Text>
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <Text numberOfLines={1} style={styles.list}>
              {listTitle}
            </Text>
            <Text role="heading" style={styles.title}>
              Notes {notes.length > 0 && <Text style={styles.count}>{notes.length}</Text>}
            </Text>
            {notes.length > 0 && (
              <View style={styles.search}>
                <Icon color={colors.muted} name="search" size={17} />
                <TextInput
                  accessibilityLabel="Search notes"
                  onChangeText={setQuery}
                  placeholder="Search notes"
                  placeholderTextColor={colors.faint}
                  ref={search}
                  returnKeyType="search"
                  style={styles.searchInput}
                  value={query}
                />
              </View>
            )}
          </View>
        }
        contentContainerStyle={styles.content}
        data={shown}
        keyExtractor={(note) => note.id}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Pressable onPress={() => onOpen(item)} role="button" style={({ pressed }) => [styles.note, pressed && styles.pressed]}>
            <Text numberOfLines={1} style={styles.noteTitle}>
              {item.title.trim() || 'Untitled'}
            </Text>
            {preview(item) ? (
              <Text numberOfLines={2} style={styles.notePreview}>
                {preview(item)}
              </Text>
            ) : null}
            <Text style={styles.noteDate}>{edited(item.updatedAt)}</Text>
          </Pressable>
        )}
      />

      <NavBar
        actions={[
          { label: 'New To-Do', icon: 'plus', onPress: onNewTask },
          { label: 'New Note', icon: 'note-plus', onPress: onNewNote },
          { label: 'Calendar', icon: 'calendar', onPress: () => onNavigate('calendar') },
          { label: 'Upcoming', icon: 'upcoming', onPress: () => onNavigate('upcoming') },
          { label: 'Search Notes', icon: 'search', onPress: () => search.current?.focus() },
        ]}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 62, paddingHorizontal: 16 },
  // room at the end for the bar along the bottom
  content: { paddingBottom: 140 },
  header: { gap: 4, paddingTop: 22, paddingBottom: 12, paddingHorizontal: 22 },
  list: { color: colors.muted, fontSize: 16, fontWeight: '600' },
  title: { color: colors.textStrong, fontSize: 34, fontWeight: '700', letterSpacing: -0.5 },
  count: { color: colors.faint, fontSize: 20, fontWeight: '600' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    marginTop: 14,
    paddingHorizontal: 14,
    backgroundColor: colors.wash,
    borderRadius: radius.md,
  },
  searchInput: { flex: 1, padding: 0, color: colors.text, fontSize: 17, outlineWidth: 0 },
  note: {
    gap: 4,
    marginHorizontal: 16,
    marginBottom: 10,
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: colors.raised,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
  },
  noteTitle: { color: colors.textStrong, fontSize: 18, fontWeight: '600' },
  notePreview: { color: colors.text3, fontSize: 15, lineHeight: 20 },
  noteDate: { marginTop: 2, color: colors.faint, fontSize: 13 },
  empty: { paddingTop: 8, paddingHorizontal: 22, color: colors.muted, fontSize: 16 },
  pressed: { opacity: 0.6 },
})
