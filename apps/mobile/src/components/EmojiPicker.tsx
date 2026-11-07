import { EMOJI_GROUPS, EMOJI_TONES, firstEmoji, inTone, searchEmoji, type Emoji } from '@rumo/core/emoji'
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { FlatList, Pressable, StyleSheet, View } from 'react-native'
import { colors, radius } from '../theme'
import { Icon } from './Icons'
import { Text, TextInput } from './Text'

const COLUMNS = 7
const ROW_HEIGHT = 46
const HEAD_HEIGHT = 34

/** A line of the list: a category's name, or a row of emoji (null is the "no emoji" cell). Fixed heights, so it can jump anywhere at once */
type Line = { key: string; top: number; height: number; head?: string; cells?: (Emoji | null)[] }

const inRows = (cells: (Emoji | null)[], key: string, top: number): Line[] =>
  Array.from({ length: Math.ceil(cells.length / COLUMNS) }, (_, row) => ({
    key: `${key}:${row}`,
    top: top + row * ROW_HEIGHT,
    height: ROW_HEIGHT,
    cells: cells.slice(row * COLUMNS, (row + 1) * COLUMNS),
  }))

// every emoji under its category, and where each category starts
const browsing = () => {
  const lines: Line[] = []
  const tops: number[] = []
  let top = 0
  EMOJI_GROUPS.forEach((group, index) => {
    tops.push(top)
    lines.push({ key: group.key, top, height: HEAD_HEIGHT, head: group.label })
    top += HEAD_HEIGHT
    const rows = inRows(index === 0 ? [null, ...group.emojis] : group.emojis, group.key, top)
    lines.push(...rows)
    top += rows.length * ROW_HEIGHT
  })
  return { lines, tops }
}

const EmojiLine = memo(function EmojiLine({
  cells,
  tone,
  value,
  none,
  onPick,
}: {
  cells: (Emoji | null)[]
  tone: number
  value?: string
  none?: ReactNode
  onPick: (emoji: string | undefined) => void
}) {
  return (
    <View style={styles.row}>
      {cells.map((cell) => {
        const char = cell && inTone(cell, tone)
        const on = cell ? char === value || cell.char === value : !value
        return (
          <Pressable
            accessibilityLabel={char ?? 'No emoji'}
            accessibilityState={{ checked: on }}
            key={cell?.char ?? 'none'}
            onPress={() => onPick(char ?? undefined)}
            role="radio"
            style={({ pressed }) => [styles.cell, on && styles.on, pressed && styles.pressed]}
          >
            {char ? <Text style={styles.emoji}>{char}</Text> : none}
          </Pressable>
        )
      })}
    </View>
  )
})

/**
 * Every emoji: search them by name in English or Portuguese (or type or paste
 * one), jump by category, and choose a skin tone. Only the rows on screen are
 * drawn, as there are nearly two thousand.
 */
export function EmojiPicker({
  value,
  none,
  onPick,
}: {
  value?: string
  /** what the "no emoji" cell shows */
  none: ReactNode
  onPick: (emoji: string | undefined) => void
}) {
  const [query, setQuery] = useState('')
  const [tone, setTone] = useState(0)
  const [choosingTone, setChoosingTone] = useState(false)
  const [category, setCategory] = useState(0)
  const list = useRef<FlatList<Line>>(null)
  const [{ lines: everything, tops }] = useState(browsing)

  // the rows keep this one for good, so a pick doesn't redraw them all; it reaches the latest handler
  const latestPick = useRef(onPick)
  useEffect(() => {
    latestPick.current = onPick
  })
  const [pick] = useState(() => (emoji: string | undefined) => latestPick.current(emoji))

  const lines = useMemo(() => (query.trim() ? inRows(searchEmoji(query), 'found', 0) : everything), [query, everything])

  const jump = (index: number) => {
    setCategory(index)
    const go = () => list.current?.scrollToOffset({ offset: tops[index], animated: false })
    if (!query) return go()
    // out of a search: the whole list has to be back before it can scroll that far
    setQuery('')
    requestAnimationFrame(go)
  }

  const search = (text: string) => {
    list.current?.scrollToOffset({ offset: 0, animated: false })
    setCategory(0)
    // an emoji typed or pasted is the choice itself
    const typed = firstEmoji(text)
    if (typed) onPick(typed)
    setQuery(typed ? '' : text)
  }

  return (
    <View style={styles.picker}>
      <View style={styles.searchRow}>
        <View style={styles.search}>
          <Icon color={colors.muted} name="search" size={18} />
          <TextInput
            accessibilityLabel="Search emoji"
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={search}
            placeholder="Search emoji"
            placeholderTextColor={colors.muted}
            returnKeyType="search"
            style={styles.searchInput}
            value={query}
          />
          {query ? (
            <Pressable accessibilityLabel="Clear search" hitSlop={10} onPress={() => search('')} role="button">
              <Icon color={colors.muted} name="close" size={16} strokeWidth={2.4} />
            </Pressable>
          ) : null}
        </View>
        <Pressable
          accessibilityLabel="Skin tone"
          accessibilityState={{ expanded: choosingTone }}
          onPress={() => setChoosingTone(!choosingTone)}
          role="button"
          style={({ pressed }) => [styles.toneButton, choosingTone && styles.on, pressed && styles.pressed]}
        >
          <Text style={styles.toneEmoji}>{EMOJI_TONES[tone]}</Text>
        </Pressable>
      </View>

      {choosingTone ? (
        <View aria-label="Skin tone" role="radiogroup" style={styles.tabs}>
          {EMOJI_TONES.map((hand, index) => (
            <Pressable
              accessibilityLabel={hand}
              accessibilityState={{ checked: index === tone }}
              key={hand}
              onPress={() => {
                setTone(index)
                setChoosingTone(false)
              }}
              role="radio"
              style={({ pressed }) => [styles.tab, index === tone && styles.on, pressed && styles.pressed]}
            >
              <Text style={styles.tabEmoji}>{hand}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <View aria-label="Categories" role="tablist" style={styles.tabs}>
          {EMOJI_GROUPS.map((group, index) => (
            <Pressable
              accessibilityLabel={group.label}
              accessibilityState={{ selected: !query.trim() && index === category }}
              key={group.key}
              onPress={() => jump(index)}
              role="tab"
              style={({ pressed }) => [styles.tab, !query.trim() && index === category && styles.on, pressed && styles.pressed]}
            >
              <Text style={styles.tabEmoji}>{group.icon}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <FlatList
        data={lines}
        extraData={[value, tone, none]}
        getItemLayout={(_, index) => ({ length: lines[index].height, offset: lines[index].top, index })}
        initialNumToRender={10}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={styles.empty}>No emoji found.</Text>}
        maxToRenderPerBatch={10}
        onScroll={(event) => {
          if (query.trim()) return
          const y = event.nativeEvent.contentOffset.y + 1
          const next = tops.findIndex((top) => top > y)
          const at = (next < 0 ? tops.length : next) - 1
          if (at >= 0 && at !== category) setCategory(at)
        }}
        ref={list}
        renderItem={({ item }) =>
          item.head ? (
            <Text role="heading" style={styles.head}>
              {item.head}
            </Text>
          ) : (
            <EmojiLine
              cells={item.cells ?? []}
              none={item.cells?.[0] === null ? none : undefined}
              onPick={pick}
              tone={tone}
              value={value}
            />
          )
        }
        scrollEventThrottle={64}
        style={styles.list}
        windowSize={5}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  picker: { flexShrink: 1 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: colors.control,
  },
  searchInput: { flex: 1, height: 44, color: colors.text, fontSize: 16 },
  toneButton: { alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: 22, backgroundColor: colors.control },
  toneEmoji: { fontSize: 22, lineHeight: 28 },
  tabs: { flexDirection: 'row', gap: 2, paddingTop: 8 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 38, borderRadius: radius.sm },
  tabEmoji: { fontSize: 19, lineHeight: 24 },
  list: { height: 340, flexShrink: 1, marginTop: 4 },
  head: { height: HEAD_HEIGHT, paddingTop: 10, paddingLeft: 6, color: colors.muted, fontSize: 14, fontWeight: '600' },
  row: { flexDirection: 'row', height: ROW_HEIGHT },
  cell: { alignItems: 'center', justifyContent: 'center', width: `${100 / COLUMNS}%`, height: ROW_HEIGHT, borderRadius: radius.md },
  emoji: { fontSize: 26, lineHeight: 32 },
  on: { backgroundColor: colors.chipOn },
  pressed: { opacity: 0.6 },
  empty: { paddingVertical: 28, textAlign: 'center', color: colors.muted, fontSize: 16 },
})
