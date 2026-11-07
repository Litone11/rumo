import { block, parseBlocks, serializeBlocks, shortcutFor, type Block, type BlockType } from '@rumo/core/notes'
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { Platform, Pressable, StyleSheet, View, type TextInputKeyPressEvent } from 'react-native'
import { colors } from '../theme'
import { CheckIcon, type IconName } from './Icons'
import { GrowingTextInput, Text, type TextField } from './Text'

/** What the bottom bar's Aa menu offers, with the markdown each kind of line is saved as */
export const BLOCK_KINDS: { type: BlockType; label: string; icon: IconName }[] = [
  { type: 'p', label: 'Text', icon: 'text' },
  { type: 'h1', label: 'Heading 1', icon: 'heading-1' },
  { type: 'h2', label: 'Heading 2', icon: 'heading-2' },
  { type: 'h3', label: 'Heading 3', icon: 'heading-3' },
  { type: 'bullet', label: 'Bulleted List', icon: 'list' },
  { type: 'number', label: 'Numbered List', icon: 'list-numbered' },
  { type: 'todo', label: 'To-Do', icon: 'checklist' },
  { type: 'quote', label: 'Quote', icon: 'quote' },
  { type: 'code', label: 'Code', icon: 'code' },
  { type: 'divider', label: 'Divider', icon: 'divider' },
]

// list lines carry on to the next one when Return is pressed
const CONTINUES: BlockType[] = ['bullet', 'number', 'todo']

const PLACEHOLDERS: Partial<Record<BlockType, string>> = {
  h1: 'Heading 1',
  h2: 'Heading 2',
  h3: 'Heading 3',
  bullet: 'List',
  number: 'List',
  todo: 'To-do',
  quote: 'Quote',
  code: 'Code',
}

const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' })

/** A text field, plus where its caret can be put (iOS and Android name it one way, the web another) */
type Field = TextField & {
  setSelection?: (start: number, end: number) => void
  setSelectionRange?: (start: number, end: number) => void
}

export type NoteEditorHandle = {
  /** turns the line being edited (or the last one) into this kind */
  setType: (type: BlockType) => void
  focusStart: () => void
}

/**
 * A note's body on iPhone: one field per line, each looking like its kind
 * (a heading, a to-do, a quote…). Return starts the next line, Backspace at
 * the start of one undoes its kind, then joins it to the line above. Typing a
 * markdown prefix ("# ", "- ", "[] ", "> ", "---") at the start of an empty
 * line also turns it into that kind. Saved as the same markdown as the Mac's.
 */
export function NoteEditor({
  initial,
  onChange,
  onKind,
  handle,
}: {
  initial: string
  /** the whole note as markdown, after every change */
  onChange: (markdown: string) => void
  /** what the line being edited is, whenever it changes line or kind (for the format bar) */
  onKind?: (type: BlockType) => void
  handle?: Ref<NoteEditorHandle>
}) {
  const [blocks, setBlocks] = useState(() => parseBlocks(initial))
  const fields = useRef(new Map<string, Field>())
  const carets = useRef(new Map<string, number>())
  // the line last typed in, which the Aa menu changes
  const current = useRef<string | null>(null)
  // where the caret goes once that line's field is on screen
  const pending = useRef<{ id: string; at: number } | null>(null)
  const [, setFocusTick] = useState(0)

  const focus = (id: string, at: number) => {
    pending.current = { id, at }
    setFocusTick((tick) => tick + 1)
  }

  useEffect(() => {
    const target = pending.current
    const field = target && fields.current.get(target.id)
    if (!target || !field) return
    pending.current = null
    field.focus()
    if (field.setSelection) field.setSelection(target.at, target.at)
    else field.setSelectionRange?.(target.at, target.at)
  })

  // tell the format bar what the line being edited is, as it changes
  const lastKind = useRef<BlockType | null>(null)
  useEffect(() => {
    const kind = blocks.find((item) => item.id === current.current)?.type
    if (kind && kind !== lastKind.current) {
      lastKind.current = kind
      onKind?.(kind)
    }
  })

  const commit = (next: Block[]) => {
    setBlocks(next)
    onChange(serializeBlocks(next))
  }

  const replace = (id: string, ...withBlocks: Block[]) => {
    const index = blocks.findIndex((item) => item.id === id)
    commit([...blocks.slice(0, index), ...withBlocks, ...blocks.slice(index + 1)])
  }

  useImperativeHandle(handle, () => ({
    setType: (type) => {
      const item = blocks.find((other) => other.id === current.current) ?? blocks[blocks.length - 1]
      if (!item) return
      if (type === 'divider') {
        const next = block()
        replace(item.id, ...(item.text || item.type !== 'p' ? [item] : []), block('divider'), next)
        return focus(next.id, 0)
      }
      replace(item.id, { ...item, type, checked: type === 'todo' ? Boolean(item.checked) : undefined })
      focus(item.id, item.text.length)
    },
    focusStart: () => blocks[0] && focus(blocks[0].id, 0),
  }))

  // ─── Typing ──────────────────────────────────────────────

  const onChangeText = (item: Block, value: string) => {
    if (item.type === 'code') {
      // Return on an empty last line leaves the code block
      if (value.endsWith('\n\n')) {
        const next = block()
        replace(item.id, { ...item, text: value.slice(0, -2) }, next)
        return focus(next.id, 0)
      }
      return replace(item.id, { ...item, text: value })
    }

    if (value.includes('\n')) {
      // Return on an empty list line ends the list
      if (!item.text && value === '\n' && item.type !== 'p') {
        replace(item.id, { ...item, type: 'p', checked: undefined })
        return focus(item.id, 0)
      }
      // Return splits the line; pasted lines each become their own
      const [first, ...rest] = value.split('\n')
      const kind = CONTINUES.includes(item.type) ? item.type : 'p'
      const added = rest.map((text) => block(kind, text))
      replace(item.id, { ...item, text: first }, ...added)
      const last = added[added.length - 1]
      return focus(last.id, added.length === 1 ? 0 : last.text.length)
    }

    if (item.type === 'p' && value.endsWith(' ') && item.text === value.slice(0, -1)) {
      const shortcut = shortcutFor(item.text)
      if (shortcut) {
        replace(item.id, { ...item, type: shortcut.type, text: '', checked: shortcut.checked })
        return focus(item.id, 0)
      }
    }
    if (item.type === 'p' && value === '---') {
      const next = block()
      replace(item.id, { ...item, type: 'divider', text: '' }, next)
      return focus(next.id, 0)
    }
    if (item.type === 'p' && value === '```') {
      replace(item.id, { ...item, type: 'code', text: '' })
      return focus(item.id, 0)
    }
    replace(item.id, { ...item, text: value })
  }

  // Backspace at the start of a line: first it goes back to plain text, then it joins the line above
  const onKeyPress = (item: Block, index: number, event: TextInputKeyPressEvent) => {
    if (event.nativeEvent.key !== 'Backspace') return
    const caret = carets.current.get(item.id) ?? item.text.length
    if (caret !== 0 && item.text) return
    // handled here: on the web the key would otherwise also delete in the line the caret moves to
    event.preventDefault()
    if (item.type !== 'p') {
      replace(item.id, { ...item, type: 'p', checked: undefined })
      return focus(item.id, 0)
    }
    const previous = blocks[index - 1]
    if (!previous) return
    if (previous.type === 'divider') {
      commit(blocks.filter((other) => other.id !== previous.id))
      return focus(item.id, 0)
    }
    commit(
      blocks
        .filter((other) => other.id !== item.id)
        .map((other) => (other.id === previous.id ? { ...other, text: other.text + item.text } : other)),
    )
    focus(previous.id, previous.text.length)
  }

  // a tap under the last line writes on: in it if it's empty text, else in a new one
  const writeOn = () => {
    const last = blocks[blocks.length - 1]
    if (last && last.type === 'p' && !last.text) return focus(last.id, 0)
    const next = block()
    commit([...blocks, next])
    focus(next.id, 0)
  }

  // each numbered line's number, counting from 1 in every run of them
  const numbers = blocks.reduce<number[]>(
    (counted, item, index) => [...counted, item.type === 'number' ? (counted[index - 1] ?? 0) + 1 : 0],
    [],
  )

  return (
    <View>
      {blocks.map((item, index) => {
        if (item.type === 'divider') {
          return <View key={item.id} style={styles.divider} />
        }

        return (
          <View key={item.id} style={[styles.line, item.type === 'quote' && styles.quoteLine, item.type === 'code' && styles.codeLine]}>
            {item.type === 'bullet' && <Text style={[styles.marker, styles.bullet]}>•</Text>}
            {item.type === 'number' && <Text style={styles.marker}>{numbers[index]}.</Text>}
            {item.type === 'todo' && (
              <Pressable
                accessibilityLabel={item.checked ? 'Mark as not done' : 'Mark as done'}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: Boolean(item.checked) }}
                hitSlop={10}
                onPress={() => replace(item.id, { ...item, checked: !item.checked })}
                style={[styles.check, item.checked && styles.checked]}
              >
                {item.checked && <CheckIcon color={colors.background} size={13} />}
              </Pressable>
            )}
            <GrowingTextInput
              onChangeText={(value) => onChangeText(item, value)}
              onFocus={() => {
                current.current = item.id
                lastKind.current = item.type
                onKind?.(item.type)
              }}
              onKeyPress={(event) => onKeyPress(item, index, event)}
              onSelectionChange={(event) => carets.current.set(item.id, event.nativeEvent.selection.start)}
              placeholder={blocks.length === 1 ? 'Start writing…' : PLACEHOLDERS[item.type]}
              placeholderTextColor={colors.faint2}
              ref={(field) => {
                if (field) fields.current.set(item.id, field as Field)
                else fields.current.delete(item.id)
              }}
              scrollEnabled={false}
              style={[styles.input, styles[item.type], item.checked && styles.done]}
              value={item.text}
            />
          </View>
        )
      })}
      <Pressable accessibilityLabel="Write on" onPress={writeOn} style={styles.tail} />
    </View>
  )
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 2 },
  input: { flex: 1, padding: 0, color: colors.text, outlineWidth: 0 },
  p: { fontSize: 17, lineHeight: 25 },
  h1: { marginTop: 14, color: colors.textStrong, fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.4 },
  h2: { marginTop: 10, color: colors.textStrong, fontSize: 23, lineHeight: 29, fontWeight: '700' },
  h3: { marginTop: 6, color: colors.textStrong, fontSize: 19, lineHeight: 26, fontWeight: '600' },
  bullet: { fontSize: 17, lineHeight: 25 },
  number: { fontSize: 17, lineHeight: 25 },
  todo: { fontSize: 17, lineHeight: 25 },
  quote: { color: colors.text3, fontSize: 17, lineHeight: 25, fontStyle: 'italic' },
  code: { color: colors.text, fontFamily: MONO, fontSize: 14, lineHeight: 21 },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 14, backgroundColor: colors.line },
  done: { color: colors.faint, textDecorationLine: 'line-through' },
  marker: { minWidth: 18, color: colors.muted, fontSize: 17, lineHeight: 25, textAlign: 'right' },
  quoteLine: { paddingLeft: 14, borderLeftWidth: 2, borderLeftColor: colors.line },
  codeLine: { marginVertical: 4, padding: 12, backgroundColor: colors.raised, borderRadius: 10 },
  check: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 20,
    height: 20,
    marginTop: 2.5,
    borderWidth: 1.5,
    borderColor: colors.checkbox,
    borderRadius: 6,
  },
  checked: { backgroundColor: colors.accent, borderColor: colors.accent },
  tail: { minHeight: 220 },
})
