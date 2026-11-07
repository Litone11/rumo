import type { BlockType } from '@rumo/core/notes'
import { useState } from 'react'
import { LayoutAnimation, Pressable, StyleSheet, View } from 'react-native'
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated'
import { colors } from '../theme'
import { BAR_HEIGHT, useBarBottom } from './ActionBar'
import { Glass } from './Glass'
import { Icon, type IconName } from './Icons'

type Kind = { type: BlockType; label: string; icon: IconName }

// the lines written most, one tap away
const MAIN: Kind[] = [
  { type: 'p', label: 'Text', icon: 'text' },
  { type: 'h1', label: 'Heading', icon: 'heading-1' },
  { type: 'bullet', label: 'Bulleted List', icon: 'list' },
  { type: 'todo', label: 'To-Do', icon: 'checklist' },
]

// the rest, a › away
const MORE: Kind[] = [
  { type: 'h2', label: 'Heading 2', icon: 'heading-2' },
  { type: 'h3', label: 'Heading 3', icon: 'heading-3' },
  { type: 'number', label: 'Numbered List', icon: 'list-numbered' },
  { type: 'quote', label: 'Quote', icon: 'quote' },
  { type: 'code', label: 'Code', icon: 'code' },
  { type: 'divider', label: 'Divider', icon: 'divider' },
]

/**
 * The bar over the keyboard in a note: what the line you're on can become.
 * The four main kinds sit in front, the › swaps in the other six in the same
 * bar (and ‹ brings the main ones back). The line's current kind is lit, and
 * tapping it again goes back to plain text. It doesn't take the keyboard away.
 */
export function NoteFormatBar({
  kind,
  keyboardOpen,
  onPick,
  onHideKeyboard,
}: {
  /** what the line being edited is now */
  kind: BlockType
  keyboardOpen: boolean
  onPick: (type: BlockType) => void
  onHideKeyboard: () => void
}) {
  const bottom = useBarBottom()
  const keyboard = useAnimatedKeyboard()
  const lift = useAnimatedStyle(() => ({ bottom: Math.max(bottom, keyboard.height.get() + 10) }))
  const [more, setMore] = useState(false)

  const flip = () => {
    LayoutAnimation.configureNext(LayoutAnimation.create(180, 'easeInEaseOut', 'opacity'))
    setMore(!more)
  }

  const choose = (type: BlockType) => {
    // lit already: tapping it again goes back to plain text
    onPick(type === kind && type !== 'p' && type !== 'divider' ? 'p' : type)
    if (more) {
      LayoutAnimation.configureNext(LayoutAnimation.create(180, 'easeInEaseOut', 'opacity'))
      setMore(false)
    }
  }

  const kinds = more ? MORE : MAIN

  return (
    <Animated.View pointerEvents="box-none" style={[styles.place, lift]}>
      <View pointerEvents="box-none" style={styles.row}>
        <Glass style={styles.bar}>
          <View aria-label="Format" role="toolbar" style={styles.kinds}>
            {kinds.map((item) => {
              const on = item.type === kind
              return (
                <Pressable
                  accessibilityLabel={item.label}
                  accessibilityState={{ selected: on }}
                  key={item.type}
                  onPress={() => choose(item.type)}
                  role="button"
                  style={({ pressed }) => [styles.kind, on && styles.on, pressed && styles.pressed]}
                >
                  <Icon color={on ? colors.accent : colors.text2} name={item.icon} size={24} strokeWidth={on ? 2.2 : 1.9} />
                </Pressable>
              )
            })}
            <View style={styles.divider} />
            <Pressable
              accessibilityLabel={more ? 'Main formats' : 'More formats'}
              onPress={flip}
              role="button"
              style={({ pressed }) => [styles.kind, pressed && styles.pressed]}
            >
              <Icon color={colors.text3} name={more ? 'chevron-left' : 'chevron-right'} size={22} strokeWidth={2.4} />
            </Pressable>
          </View>
        </Glass>

        {keyboardOpen && !more && (
          <Pressable
            accessibilityLabel="Hide Keyboard"
            onPress={onHideKeyboard}
            role="button"
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Glass interactive style={styles.hide}>
              <Icon color={colors.text2} name="chevron-down" size={22} strokeWidth={2.2} />
            </Glass>
          </Pressable>
        )}
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bar: { height: BAR_HEIGHT, borderRadius: BAR_HEIGHT / 2, borderCurve: 'continuous' },
  kinds: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 8 },
  kind: { alignItems: 'center', justifyContent: 'center', width: 48, height: 50, borderRadius: 25 },
  on: { backgroundColor: colors.chipOn },
  divider: { width: StyleSheet.hairlineWidth, height: 26, marginHorizontal: 2, backgroundColor: colors.line },
  hide: { alignItems: 'center', justifyContent: 'center', width: BAR_HEIGHT, height: BAR_HEIGHT, borderRadius: BAR_HEIGHT / 2 },
  pressed: { transform: [{ scale: 0.92 }] },
})
