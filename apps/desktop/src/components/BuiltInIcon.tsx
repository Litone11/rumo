import type { ReactNode } from 'react'

/** The fixed lists, with Things-style solid glyphs in their own colours */
export type BuiltIn = 'inbox' | 'today' | 'calendar' | 'upcoming' | 'anytime' | 'someday' | 'logbook' | 'trash'

export const BUILT_IN_COLORS: Record<BuiltIn, string> = {
  inbox: '#3d8bfd',
  today: '#f7c544',
  // not a Things list; violet keeps it apart from Upcoming's red
  calendar: '#9d84f5',
  upcoming: '#f0555a',
  anytime: '#3fb7a9',
  someday: '#c9ad7f',
  logbook: '#43b864',
  trash: '#8f98a5',
}

const glyphs: Record<BuiltIn, ReactNode> = {
  // a tray
  inbox: (
    <path
      clipRule="evenodd"
      d="M5.3 3.5h13.4c.75 0 1.4.5 1.6 1.2L22 11.5v7a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-7l1.7-6.8c.2-.7.85-1.2 1.6-1.2Zm-.95 8h4.4l1.25 2.6h4l1.25-2.6h4.4l-1.5-6H5.85Z"
      fillRule="evenodd"
    />
  ),
  // a star
  today: (
    <path d="m12 2.6 2.8 5.75 6.3.92-4.55 4.43 1.07 6.27L12 17l-5.62 2.97 1.07-6.27L2.9 9.27l6.3-.92Z" />
  ),
  // a month grid
  calendar: (
    <path
      clipRule="evenodd"
      d="M7 2.5c.55 0 1 .45 1 1V4h8v-.5a1 1 0 1 1 2 0V4h1a2.5 2.5 0 0 1 2.5 2.5v12A2.5 2.5 0 0 1 19 21H5a2.5 2.5 0 0 1-2.5-2.5v-12A2.5 2.5 0 0 1 5 4h1v-.5c0-.55.45-1 1-1ZM4.5 9.5v9c0 .28.22.5.5.5h14a.5.5 0 0 0 .5-.5v-9Zm2 2h3v3h-3Zm4.5 0h3v3h-3Zm4.5 0h3v3h-3Z"
      fillRule="evenodd"
    />
  ),
  // a calendar page with the days ahead
  upcoming: (
    <path
      clipRule="evenodd"
      d="M5 4h14a2.5 2.5 0 0 1 2.5 2.5v12A2.5 2.5 0 0 1 19 21H5a2.5 2.5 0 0 1-2.5-2.5v-12A2.5 2.5 0 0 1 5 4Zm-.5 5.5v9c0 .28.22.5.5.5h14a.5.5 0 0 0 .5-.5v-9ZM7 12h2v2H7Zm4 0h2v2h-2Zm4 0h2v2h-2Zm-8 3.5h2v2H7Zm4 0h2v2h-2Z"
      fillRule="evenodd"
    />
  ),
  // stacked layers
  anytime: (
    <>
      <path d="M12 2.8 21.2 7.6 12 12.4 2.8 7.6Z" />
      <path d="m4.6 11.1 7.4 3.85 7.4-3.85 1.8.95L12 16.9l-9.2-4.85Z" opacity="0.7" />
      <path d="m4.6 15.6 7.4 3.85 7.4-3.85 1.8.95L12 21.4l-9.2-4.85Z" opacity="0.45" />
    </>
  ),
  // an archive box
  someday: (
    <path
      clipRule="evenodd"
      d="M3.5 4h17A1.5 1.5 0 0 1 22 5.5V8a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5.5A1.5 1.5 0 0 1 3.5 4ZM3.5 10.5h17V18a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18Zm5.5 2.5a1 1 0 1 0 0 2h6a1 1 0 1 0 0-2Z"
      fillRule="evenodd"
    />
  ),
  // a bin
  trash: (
    <path
      clipRule="evenodd"
      d="M9.5 2.5h5a1.5 1.5 0 0 1 1.5 1.5v1h4a1 1 0 1 1 0 2h-.8l-.9 12.2A2.5 2.5 0 0 1 15.8 21.5H8.2a2.5 2.5 0 0 1-2.5-2.3L4.8 7H4a1 1 0 0 1 0-2h4V4a1.5 1.5 0 0 1 1.5-1.5Zm.5 2.5h4V4.5h-4ZM10 10a1 1 0 0 0-1 1v6a1 1 0 1 0 2 0v-6a1 1 0 0 0-1-1Zm4 0a1 1 0 0 0-1 1v6a1 1 0 1 0 2 0v-6a1 1 0 0 0-1-1Z"
      fillRule="evenodd"
    />
  ),
  // a ticked box
  logbook: (
    <path
      clipRule="evenodd"
      d="M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm10.85 5.4a1 1 0 0 0-1.42.02l-4.98 5.16-2.18-2.12a1 1 0 1 0-1.4 1.43l2.9 2.82a1 1 0 0 0 1.41-.02l5.7-5.88a1 1 0 0 0-.03-1.41Z"
      fillRule="evenodd"
    />
  ),
}

export function BuiltInIcon({ list, size = 18 }: { list: BuiltIn; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      className="builtin-icon"
      fill={BUILT_IN_COLORS[list]}
      height={size}
      viewBox="0 0 24 24"
      width={size}
    >
      {glyphs[list]}
    </svg>
  )
}
