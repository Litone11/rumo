import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated'
import { colors } from '../theme'
import { BAR_HEIGHT, useBarBottom } from './ActionBar'
import { Glass } from './Glass'
import { Icon, type IconName } from './Icons'
import { Text } from './Text'

export type NavAction = {
  label: string
  /** an icon, or a short text such as "Aa" */
  icon: IconName | { text: string }
  onPress: () => void
  /** the page it opens is the one showing */
  active?: boolean
}

/** The current screen's actions in a glass capsule that rides up over the keyboard. */
export function NavBar({ actions, alignRight = false }: { actions: NavAction[]; alignRight?: boolean }) {
  const bottom = useBarBottom()
  const keyboard = useAnimatedKeyboard()
  const lift = useAnimatedStyle(() => ({ bottom: Math.max(bottom, keyboard.height.get() + 10) }))

  return (
    <Animated.View pointerEvents="box-none" style={[styles.place, alignRight && styles.placeRight, lift]}>
      <Glass style={styles.bar}>
        <View aria-label="Actions" role="toolbar" style={styles.row}>
          {actions.map((action) => {
            const color = action.active ? colors.textStrong : colors.text2
            return (
              <Pressable
                accessibilityLabel={action.label}
                accessibilityState={{ selected: action.active }}
                hitSlop={4}
                key={action.label}
                onPress={action.onPress}
                role="button"
                style={({ pressed }) => [styles.action, action.active && styles.active, pressed && styles.pressed]}
              >
                {typeof action.icon === 'string' ? (
                  <Icon color={color} name={action.icon} size={24} strokeWidth={1.9} />
                ) : (
                  <Text style={[styles.text, { color }]}>{action.icon.text}</Text>
                )}
              </Pressable>
            )
          })}
        </View>
      </Glass>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  placeRight: { alignItems: 'flex-end', paddingHorizontal: 16 },
  bar: { height: BAR_HEIGHT, borderRadius: BAR_HEIGHT / 2, borderCurve: 'continuous' },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8 },
  action: { alignItems: 'center', justifyContent: 'center', width: 52, height: 50, borderRadius: 25 },
  active: { backgroundColor: colors.chip },
  text: { fontSize: 19, fontWeight: '700', letterSpacing: -0.3 },
  pressed: { transform: [{ scale: 0.92 }] },
})
