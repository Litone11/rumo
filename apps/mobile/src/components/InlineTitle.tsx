import { useRef, useState } from 'react'
import { StyleSheet, type StyleProp, type TextStyle } from 'react-native'
import { colors } from '../theme'
import { TextInput } from './Text'

/**
 * A name edited where it's shown (a list's title, a heading): it saves when
 * you press Return or leave the field. Left empty, it keeps the old name.
 */
export function InlineTitle({
  value,
  label,
  startEmpty = false,
  autoFocus = false,
  wraps = false,
  onCommit,
  style,
}: {
  value: string
  label: string
  /** a list just made: the field starts empty, its default name as the placeholder */
  startEmpty?: boolean
  autoFocus?: boolean
  /** a long name runs onto more lines instead of being cut; Return still saves */
  wraps?: boolean
  onCommit: (title: string) => void
  style?: StyleProp<TextStyle>
}) {
  const [text, setText] = useState(startEmpty ? '' : value)
  // follow renames made elsewhere (the Mac) while the field isn't being edited
  const [editing, setEditing] = useState(false)
  const [shown, setShown] = useState(value)
  if (!editing && value !== shown) {
    setShown(value)
    setText(value)
  }

  // Return saves and then leaves the field, which would save again
  const saved = useRef(false)
  const save = () => {
    if (saved.current) return
    saved.current = true
    setEditing(false)
    const title = text.trim()
    if (title && title !== value) onCommit(title)
    else setText(value)
  }

  return (
    <TextInput
      accessibilityLabel={label}
      autoFocus={autoFocus}
      multiline={wraps}
      onBlur={save}
      onChangeText={setText}
      onFocus={() => {
        saved.current = false
        setEditing(true)
      }}
      onSubmitEditing={save}
      placeholder={value}
      placeholderTextColor={colors.faint2}
      returnKeyType="done"
      style={[styles.input, style]}
      submitBehavior="blurAndSubmit"
      value={text}
    />
  )
}

const styles = StyleSheet.create({
  input: { minWidth: 0, padding: 0, outlineWidth: 0 },
})
