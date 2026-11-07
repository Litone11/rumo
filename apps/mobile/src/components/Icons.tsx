import Svg, { Circle, Path } from 'react-native-svg'

/** Things' Today star, solid yellow (the same glyph as on the Mac) */
export function StarIcon({ size = 18, color }: { size?: number; color: string }) {
  return (
    <Svg fill={color} height={size} viewBox="0 0 24 24" width={size}>
      <Path d="m12 2.6 2.8 5.75 6.3.92-4.55 4.43 1.07 6.27L12 17l-5.62 2.97 1.07-6.27L2.9 9.27l6.3-.92Z" />
    </Svg>
  )
}

// Line icons, drawn the same way as the Mac's
const PATHS = {
  smile: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8.5 14.5a4.2 4.2 0 0 0 7 0M9 9.5h.01M15 9.5h.01',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  'sign-out': 'M10 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9',
  sidebar: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM9 4v16M5.5 8h1M5.5 11h1',
  'chevron-right': 'm9 5 7 7-7 7',
  'chevron-left': 'm15 5-7 7 7 7',
  move: 'M4 12h15M13 6l6 6-6 6',
  select: 'M4 7h9M4 12h9M4 17h9',
  'check-square': 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm2.5 8 2.5 2.5 5-5',
  duplicate: 'M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1ZM5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5M14 12v6M11 15h6',
  project: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Zm0 0v9l6.4 6.4',
  share: 'M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1',
  calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM3 10h18M8 3v4M16 3v4M7.5 14h1M11.5 14h1M15.5 14h1M7.5 17.5h1M11.5 17.5h1',
  clock: 'M12 7v5l3 2',
  notes: 'M6 4h12v16H6ZM9 9h6M9 13h6M9 17h3',
  'chevron-down': 'm5 9 7 7 7-7',
  plus: 'M12 5v14M5 12h14',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  checklist: 'm4 7 1.5 1.5L8 6M4 15l1.5 1.5L8 14M12 7h8M12 15h8',
  repeat: 'M17 3l3 3-3 3M20 6H8a4 4 0 0 0-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 0 0 4-4v-1',
  close: 'M6 6l12 12M18 6 6 18',
  heading: 'M4 7h16M4 12h10M4 17h7',
  account: 'M5 20a7 7 0 0 1 14 0',
  search: 'm20 20-3.5-3.5',
  'note-plus': 'M14 3.5H6v17h12V7.5ZM14 3.5v4h4M12 11v6M9 14h6',
  // the kinds of line in a note, for the menu that turns a line into one
  text: 'M5 6.5V5h14v1.5M12 5v14M9.5 19h5',
  'heading-1': 'M4 6v12M12 6v12M4 12h8M17 10l2.5-2v10',
  'heading-2': 'M4 6v12M12 6v12M4 12h8M16.5 10a2.5 2.5 0 0 1 5 0c0 2.5-5 4.5-5 8h5',
  'heading-3': 'M4 6v12M12 6v12M4 12h8M16.5 8h4.5l-2.5 3.5a2.75 2.75 0 1 1-2.5 4.5',
  list: 'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01',
  'list-numbered': 'M10 6.5h10M10 12h10M10 17.5h10M4 5h1.5v4M4 9h3M4 15.5a1.5 1.5 0 0 1 3 0c0 1.5-3 2-3 3.5h3',
  quote: 'M5 6v12M9 8h10M9 12h10M9 16h6',
  code: 'm8.5 7.5-5 4.5 5 4.5M15.5 7.5l5 4.5-5 4.5M13.5 5l-3 14',
  divider: 'M4 12h16M8 7h8M8 17h8',
} as const

export type IconName = keyof typeof PATHS

export function Icon({
  name,
  size = 18,
  color,
  strokeWidth = 2,
}: {
  name: IconName
  size?: number
  color: string
  strokeWidth?: number
}) {
  return (
    <Svg
      fill="none"
      height={size}
      stroke={color}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={strokeWidth}
      viewBox="0 0 24 24"
      width={size}
    >
      {name === 'search' && <Circle cx={11} cy={11} r={7} />}
      {name === 'account' && <Circle cx={12} cy={8.5} r={3.5} />}
      {name === 'clock' && <Circle cx={12} cy={12} r={9} />}
      {name === 'select' && (
        <>
          <Circle cx={18.5} cy={7} r={1.8} fill={color} />
          <Circle cx={18.5} cy={12} r={1.8} />
          <Circle cx={18.5} cy={17} r={1.8} />
        </>
      )}
      <Path d={PATHS[name]} />
    </Svg>
  )
}

/** The tick in a done checkbox: heavier than the other line icons */
export function CheckIcon({ size = 12, color }: { size?: number; color: string }) {
  return <Icon color={color} name="check" size={size} strokeWidth={3.2} />
}

/** "More": three dots, as in Things' round button */
export function DotsIcon({ size = 20, color }: { size?: number; color: string }) {
  return (
    <Svg fill={color} height={size} viewBox="0 0 24 24" width={size}>
      <Circle cx={5} cy={12} r={2} />
      <Circle cx={12} cy={12} r={2} />
      <Circle cx={19} cy={12} r={2} />
    </Svg>
  )
}
