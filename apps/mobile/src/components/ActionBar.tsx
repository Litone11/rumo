import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors } from '../theme'
import { Glass } from './Glass'
import { DotsIcon, Icon, type IconName } from './Icons'
import { Text } from './Text'

export type BarAction = { icon: IconName; label: string; onPress: () => void; iconOnly?: boolean }

/** How tall the bar is, and how wide the compact one, so the … menu can open just above its end */
export const BAR_HEIGHT = 64
export const COMPACT_WIDTH = 236

/** How far above the screen's bottom edge the bar sits, keyboard aside */
export const useBarBottom = () => Math.max(useSafeAreaInsets().bottom, 14) + 4

/**
 * Things' floating glass bar: for the selected to-dos (When, Move, Delete),
 * or, compact, under an open to-do (Move, Delete). The … holds the rest.
 * It rides up over the keyboard while one is showing.
 */
export function ActionBar({ actions, compact = false, onMore }: { actions: BarAction[]; compact?: boolean; onMore: () => void }) {
  const bottom = useBarBottom()
  const keyboard = useAnimatedKeyboard()
  const lift = useAnimatedStyle(() => ({ bottom: Math.max(bottom, keyboard.height.get() + 10) }))

  return (
    <Animated.View pointerEvents="box-none" style={[styles.place, compact && styles.placeCompact, lift]}>
      <Glass style={[styles.bar, compact && styles.compact]}>
        <View aria-label={compact ? 'To-do actions' : 'Selected to-dos'} role="toolbar" style={styles.row}>
          {actions.map((action) => (
            <Pressable
              accessibilityLabel={action.label}
              key={action.label}
              onPress={action.onPress}
              role="button"
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}
            >
              <Icon color={colors.text} name={action.icon} size={22} strokeWidth={1.9} />
              {!action.iconOnly && <Text style={styles.label}>{action.label}</Text>}
            </Pressable>
          ))}
          <Pressable accessibilityLabel="More" onPress={onMore} role="button" style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
            <DotsIcon color={colors.text} size={22} />
          </Pressable>
        </View>
      </Glass>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 16, right: 16 },
  placeCompact: { left: 0, right: 0, alignItems: 'center' },
  bar: { height: BAR_HEIGHT, borderRadius: BAR_HEIGHT / 2, borderCurve: 'continuous' },
  compact: { width: COMPACT_WIDTH },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 12, paddingRight: 6 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 52, paddingHorizontal: 8 },
  label: { color: colors.text, fontSize: 17, fontWeight: '600' },
  more: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  pressed: { transform: [{ scale: 0.94 }] },
})
