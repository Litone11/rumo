import { useState, type ComponentRef, type Ref } from 'react'
import {
  Platform,
  StyleSheet,
  Text as NativeText,
  TextInput as NativeTextInput,
  type TextInputProps,
  type TextProps,
} from 'react-native'

/** A text field on screen, for focusing it and placing its caret */
export type TextField = ComponentRef<typeof NativeTextInput>

/** SF Pro Rounded, the rounded system font iOS 26 pairs with Liquid Glass; the web gets it where Safari has it */
export const FONT = Platform.select({ ios: 'ui-rounded', web: 'ui-rounded, -apple-system, system-ui, sans-serif' })

/** Text in the app's font */
export function Text({ style, ...props }: TextProps) {
  return <NativeText {...props} style={[styles.font, style]} />
}

/** A text field in the app's font */
export function TextInput({ style, ref, ...props }: TextInputProps & { ref?: Ref<TextField> }) {
  return <NativeTextInput {...props} ref={ref} style={[styles.font, style]} />
}

/**
 * A multi-line field exactly as tall as its text. iOS and Android size one on
 * their own; the web's is a fixed-height textarea, so there it follows its content.
 */
export function GrowingTextInput({ style, ref, onContentSizeChange, ...props }: TextInputProps & { ref?: Ref<TextField> }) {
  const [height, setHeight] = useState<number>()
  return (
    <NativeTextInput
      {...props}
      multiline
      onContentSizeChange={(event) => {
        if (Platform.OS === 'web') setHeight(event.nativeEvent.contentSize.height)
        onContentSizeChange?.(event)
      }}
      ref={ref}
      rows={1}
      style={[styles.font, style, height !== undefined && { height }]}
    />
  )
}

const styles = StyleSheet.create({
  font: { fontFamily: FONT },
})
