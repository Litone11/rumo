import type { ReactNode } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import { colors } from '../theme'
import { Glass } from './Glass'
import { Text } from './Text'

// glass shouldn't be faded, so a press shrinks the button a touch instead
const pressedScale = ({ pressed }: { pressed: boolean }) => ({ transform: [{ scale: pressed ? 0.94 : 1 }] })

/** Things' round buttons at the top of a list (back, more), in Liquid Glass */
export function RoundButton({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable accessibilityLabel={label} hitSlop={6} onPress={onPress} role="button" style={pressedScale}>
      <Glass interactive style={styles.button}>
        {children}
      </Glass>
    </Pressable>
  )
}

/** Things' blue pill, for Done, in tinted glass */
export function PillButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} role="button" style={pressedScale}>
      <Glass interactive style={styles.pill} tint={colors.accent}>
        <Text style={styles.pillText}>{label}</Text>
      </Glass>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 46,
    height: 46,
    borderRadius: 23,
  },
  pill: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 46,
    paddingHorizontal: 22,
    borderRadius: 23,
  },
  pillText: { color: colors.accentInk, fontSize: 17, fontWeight: '600' },
})
