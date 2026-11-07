import { formatRelative } from '@rumo/core/dates'
import type { BlockType } from '@rumo/core/notes'
import type { Note } from '@rumo/core/types'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { useEffect, useRef, useState } from 'react'
import { Alert, Keyboard, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors } from '../theme'
import { DotsIcon, Icon } from './Icons'
import { NoteEditor, type NoteEditorHandle } from './NoteEditor'
import { NoteFormatBar } from './NoteFormatBar'
import { RoundButton } from './RoundButton'
import { PopoverMenu, WhenSheet } from './Sheets'
import { GrowingTextInput, Text } from './Text'

const SAVE_DELAY = 400

const fileNameFor = (title: string) => (title.replace(/[\\/:*?"<>|]/g, '-').trim() || 'Untitled').slice(0, 100)

/** The note as a .md file in the share sheet (AirDrop, Mail, Messages, Files…); the web downloads it */
const shareMarkdown = async (title: string, markdown: string) => {
  const name = `${fileNameFor(title)}.md`
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown' }))
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
    URL.revokeObjectURL(url)
    return
  }
  const file = new File(Paths.cache, name)
  if (file.exists) file.delete()
  file.create()
  file.writeSync(markdown)
  await Sharing.shareAsync(file.uri, { mimeType: 'text/markdown', UTI: 'net.daringfireball.markdown', dialogTitle: title })
}

/** Asks before deleting: a note can't be brought back */
const confirmDelete = (title: string, onDelete: () => void) => {
  const name = title.trim() || 'Untitled'
  if (Platform.OS === 'web') {
    if (window.confirm(`Delete “${name}”? This can’t be undone.`)) onDelete()
    return
  }
  Alert.alert(`Delete “${name}”?`, 'This can’t be undone.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: onDelete },
  ])
}

/**
 * A note open full screen: back to its list's notes at the top left, its
 * share and delete under the … at the top right, and a format bar over the
 * keyboard to turn a line into a heading, a list, a to-do and so on. Saves as you
 * type. Mount it with the note's id as its key: it reads the note once.
 */
export function NotePage({
  note,
  listName,
  today,
  onBack,
  onSave,
  onDelete,
}: {
  note: Note
  /** the project or area it belongs to (or Inbox), above the title */
  listName: string
  today: Date
  onBack: () => void
  onSave: (fields: Partial<Pick<Note, 'title' | 'body' | 'when'>>) => void
  onDelete: () => void
}) {
  const insets = useSafeAreaInsets()
  const [title, setTitle] = useState(note.title)
  const [menu, setMenu] = useState<'more' | 'date' | null>(null)
  const [when, setWhen] = useState(note.when)
  // what the line being edited is, lit in the format bar
  const [kind, setKind] = useState<BlockType>('p')
  const [typing, setTyping] = useState(false)
  const editor = useRef<NoteEditorHandle>(null)
  const body = useRef(note.body)
  const pending = useRef<Partial<Pick<Note, 'title' | 'body'>>>({})
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const flush = () => {
    clearTimeout(timer.current)
    if (Object.keys(pending.current).length === 0) return
    onSave(pending.current)
    pending.current = {}
  }

  const schedule = (fields: Partial<Pick<Note, 'title' | 'body'>>) => {
    pending.current = { ...pending.current, ...fields }
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, SAVE_DELAY)
  }

  // leaving the note saves what's still waiting
  const latestFlush = useRef(flush)
  useEffect(() => {
    latestFlush.current = flush
  })
  useEffect(() => () => latestFlush.current(), [])

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setTyping(true))
    const hidden = Keyboard.addListener('keyboardDidHide', () => setTyping(false))
    return () => {
      shown.remove()
      hidden.remove()
    }
  }, [])

  // the note as one .md file: its title as the top heading, then its body
  const asMarkdown = () => (title.trim() ? `# ${title.trim()}\n\n${body.current}` : body.current).trimEnd() + '\n'

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.bar}>
        <RoundButton label="Notes" onPress={onBack}>
          <Icon color={colors.text} name="chevron-left" size={24} strokeWidth={2.4} />
        </RoundButton>
        <RoundButton label="More" onPress={() => setMenu('more')}>
          <DotsIcon color={colors.text} size={22} />
        </RoundButton>
      </View>

      <ScrollView
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={styles.content}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
      >
        <Text numberOfLines={1} style={styles.list}>
          {listName}
        </Text>
        <GrowingTextInput
          accessibilityLabel="Title"
          autoFocus={!note.title && !note.body}
          onChangeText={(value) => {
            // Return in the title moves on to the body
            if (value.includes('\n')) return editor.current?.focusStart()
            setTitle(value)
            schedule({ title: value })
          }}
          placeholder="Untitled"
          placeholderTextColor={colors.faint2}
          scrollEnabled={false}
          style={styles.title}
          value={title}
        />
        <Pressable
          accessibilityLabel={when ? `Date: ${formatRelative(when, today)}. Change` : 'Add a date'}
          hitSlop={8}
          onPress={() => {
            Keyboard.dismiss()
            setMenu('date')
          }}
          role="button"
          style={({ pressed }) => [styles.date, pressed && styles.pressed]}
        >
          <Icon color={when ? colors.today : colors.muted} name="calendar" size={18} />
          <Text style={[styles.dateText, when ? styles.dateSet : null]}>{when ? formatRelative(when, today) : 'Add Date'}</Text>
        </Pressable>
        <NoteEditor
          handle={editor}
          initial={note.body}
          onKind={setKind}
          onChange={(markdown) => {
            body.current = markdown
            schedule({ body: markdown })
          }}
        />
      </ScrollView>

      <NoteFormatBar
        keyboardOpen={typing}
        kind={kind}
        onHideKeyboard={() => Keyboard.dismiss()}
        onPick={(type) => editor.current?.setType(type)}
      />

      {menu === 'date' && (
        <WhenSheet
          allowSomeday={false}
          onClose={() => setMenu(null)}
          onPick={(day) => {
            setWhen(day)
            onSave({ when: day })
            setMenu(null)
          }}
          title="Date"
          today={today}
          value={when}
        />
      )}

      {menu === 'more' && (
        <PopoverMenu
          groups={[
            [{ label: 'Share as Markdown', icon: 'share', onPress: () => shareMarkdown(title, asMarkdown()) }],
            [
              {
                label: 'Delete Note',
                icon: 'trash',
                destructive: true,
                onPress: () =>
                  confirmDelete(title, () => {
                    clearTimeout(timer.current)
                    pending.current = {}
                    onDelete()
                  }),
              },
            ],
          ]}
          onClose={() => setMenu(null)}
          right={16}
          top={insets.top + 62}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 62, paddingHorizontal: 16 },
  content: { paddingTop: 18, paddingHorizontal: 22 },
  list: { color: colors.muted, fontSize: 16, fontWeight: '600' },
  date: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, marginBottom: 18 },
  dateText: { color: colors.muted, fontSize: 16 },
  dateSet: { color: colors.text2, fontWeight: '600' },
  pressed: { opacity: 0.6 },
  title: {
    marginTop: 4,
    marginBottom: 14,
    padding: 0,
    color: colors.textStrong,
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.5,
    outlineWidth: 0,
  },
})
