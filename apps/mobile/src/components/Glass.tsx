import { BlurView } from 'expo-blur'
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect'
import type { ReactNode } from 'react'
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { colors } from '../theme'

// iOS 26's Liquid Glass, checked once; some iOS 26 betas lack the API and would crash
const liquid = Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable()

/**
 * A surface of iOS Liquid Glass: the round buttons, the + button, the action
 * bar, menus and sheets. Before iOS 26 (and on the web) it's frosted blur instead.
 */
export function Glass({
  style,
  tint,
  interactive = false,
  children,
}: {
  style?: StyleProp<ViewStyle>
  /** a coloured glass, e.g. Things' blue for the + and Done */
  tint?: string
  /** shimmers under the finger, for buttons */
  interactive?: boolean
  children?: ReactNode
}) {
  if (liquid) {
    return (
      <GlassView colorScheme="dark" glassEffectStyle="regular" isInteractive={interactive} style={style} tintColor={tint}>
        {children}
      </GlassView>
    )
  }

  return (
    <View style={[style, styles.fallback, tint ? { backgroundColor: tint } : null]}>
      {/* behind the content: on the web an absolute view would otherwise paint over it */}
      {!tint && <BlurView intensity={50} style={[StyleSheet.absoluteFill, styles.blur]} tint="systemChromeMaterialDark" />}
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  fallback: {
    overflow: 'hidden',
    zIndex: 0,
    backgroundColor: 'rgba(42, 46, 55, 0.78)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.glassEdge,
  },
  blur: { zIndex: -1 },
})
