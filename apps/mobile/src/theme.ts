/** Things 3's dark look on iPhone: blue-grey ground, raised cards, one blue for actions */
export const colors = {
  background: '#1d2028',
  /** cards and modals over the list */
  raised: '#2a2e37',
  /** the Calendar's panel, up to the top of the screen */
  panel: '#262a32',
  /** the round buttons at the top, and other frosted controls */
  glass: 'rgba(58, 63, 74, 0.72)',
  glassEdge: 'rgba(214, 224, 240, 0.08)',
  backdrop: 'rgba(8, 10, 14, 0.55)',
  control: '#353a45',
  line: '#343944',
  textStrong: '#f4f6f9',
  text: '#e8ebf0',
  text2: '#c6ccd5',
  text3: '#aab2bd',
  muted: '#8f98a5',
  faint: '#7b8491',
  faint2: '#5d6571',
  /** the + button, Done, the selected row: Things' blue */
  accent: '#3d8bfd',
  accentInk: '#ffffff',
  selectedRow: '#264c86',
  checkbox: '#7b8491',
  today: '#f7c544',
  danger: '#e5484d',
  dangerText: '#f3a0a3',
  /** the When action behind a row swiped right */
  when: '#e6b800',
  pill: 'rgba(214, 224, 240, 0.1)',
  wash: 'rgba(214, 224, 240, 0.06)',
  selected: 'rgba(214, 224, 240, 0.08)',
  chip: 'rgba(214, 224, 240, 0.08)',
  chipOn: 'rgba(214, 224, 240, 0.14)',
}

export const radius = { sm: 9, md: 12, lg: 16, card: 22 }

/** A list colour lightened so it reads as text on the dark ground */
export const tint = (hex: string, amount = 0.3) => {
  const value = Number.parseInt(hex.slice(1), 16)
  const channel = (shift: number) => {
    const c = (value >> shift) & 255
    return Math.round(c + (255 - c) * amount)
  }
  return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`
}
