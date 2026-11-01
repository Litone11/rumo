import {
  Platform,
  StyleSheet,
  Text as NativeText,
  TextInput as NativeTextInput,
  type TextInputProps,
  type TextProps,
} from 'react-native'

/** SF Pro Rounded, the rounded system font iOS 26 pairs with Liquid Glass; the web gets it where Safari has it */
export const FONT = Platform.select({ ios: 'ui-rounded', web: 'ui-rounded, -apple-system, system-ui, sans-serif' })

/** Text in the app's font */
export function Text({ style, ...props }: TextProps) {
  return <NativeText {...props} style={[styles.font, style]} />
}

/** A text field in the app's font */
export function TextInput({ style, ...props }: TextInputProps) {
  return <NativeTextInput {...props} style={[styles.font, style]} />
}

const styles = StyleSheet.create({
  font: { fontFamily: FONT },
})
