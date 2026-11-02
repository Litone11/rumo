import type { Note } from '@rumo/core/types'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { useEffect, useRef, useState } from 'react'
import { Alert, Keyboard, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors } from '../theme'
import { BAR_HEIGHT, useBarBottom } from './ActionBar'
import { DotsIcon, Icon } from './Icons'
import { NavBar } from './NavBar'
import { BLOCK_KINDS, NoteEditor, type NoteEditorHandle } from './NoteEditor'
import { RoundButton } from './RoundButton'
import { PopoverMenu } from './Sheets'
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
 * share and delete under the … at the top right, the Aa menu in the bar at
 * the bottom to turn a line into a heading, a to-do and so on. Saves as you
 * type. Mount it with the note's id as its key: it reads the note once.
 */
export function NotePage({
  note,
  listName,
  onBack,
  onSave,
  onDelete,
}: {
  note: Note
  /** the project or area it belongs to (or Inbox), above the title */
  listName: string
  onBack: () => void
  onSave: (fields: Partial<Pick<Note, 'title' | 'body'>>) => void
  onDelete: () => void
}) {
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const barBottom = useBarBottom()
  const [title, setTitle] = useState(note.title)
  const [menu, setMenu] = useState<'more' | 'kinds' | null>(null)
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
        <NoteEditor
          handle={editor}
          initial={note.body}
          onChange={(markdown) => {
            body.current = markdown
            schedule({ body: markdown })
          }}
        />
      </ScrollView>

      <NavBar
        actions={[
          {
            label: 'Turn Into',
            icon: { text: 'Aa' },
            onPress: () => {
              // the menu opens over the bar, so the keyboard steps aside; picking puts the caret back
              Keyboard.dismiss()
              setMenu('kinds')
            },
          },
          { label: 'To-Do', icon: 'checklist', onPress: () => editor.current?.setType('todo') },
          ...(typing ? [{ label: 'Hide Keyboard', icon: 'chevron-down' as const, onPress: () => Keyboard.dismiss() }] : []),
        ]}
      />

      {menu === 'kinds' && (
        <PopoverMenu
          bottom={barBottom + BAR_HEIGHT + 10}
          groups={[BLOCK_KINDS.map((kind) => ({ label: kind.label, icon: kind.icon, onPress: () => editor.current?.setType(kind.type) }))]}
          onClose={() => setMenu(null)}
          right={Math.max(16, (width - 260) / 2)}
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
