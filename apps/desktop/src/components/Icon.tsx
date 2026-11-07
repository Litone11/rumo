import type { ReactNode } from 'react'

export type IconName =
  | 'inbox'
  | 'today'
  | 'calendar'
  | 'upcoming'
  | 'logbook'
  | 'plus'
  | 'search'
  | 'chevron-left'
  | 'chevron-right'
  | 'chevron-down'
  | 'notes-panel'
  | 'clock'
  | 'trash'
  | 'close'
  | 'check'
  | 'sign-out'
  | 'area'
  | 'more'
  | 'calendars'
  | 'smile'
  | 'repeat'
  | 'flag'
  | 'checklist'
  | 'grip'
  | 'restore'
  | 'heading'
  | 'project'
  | 'star'
  | 'sunrise'
  | 'next-week'
  | 'box'
  | 'notes'
  | 'text'
  | 'note-plus'
  | 'share'
  | 'download'
  | 'sidebar'
  | 'heading-1'
  | 'heading-2'
  | 'heading-3'
  | 'list'
  | 'list-numbered'
  | 'quote'
  | 'code'
  | 'divider'

const paths: Record<IconName, ReactNode> = {
  inbox: (
    <>
      <path d="M4 5.5h16v13H4z" />
      <path d="M4 14h4l1.5 2h5L16 14h4" />
    </>
  ),
  today: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
      <path d="M8 3v4M16 3v4M3.5 10h17" />
    </>
  ),
  upcoming: <path d="M5 12h14M13 6l6 6-6 6" />,
  logbook: <path d="M6 3h12v18l-6-4-6 4z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </>
  ),
  'chevron-left': <path d="m15 18-6-6 6-6" />,
  'chevron-right': <path d="m9 18 6-6-6-6" />,
  'chevron-down': <path d="m6 9 6 6 6-6" />,
  'notes-panel': (
    <>
      <rect x="6.5" y="3.5" width="13" height="17" rx="2" />
      <path d="M4 8h4.5M4 12h4.5M4 16h4.5M11.5 8.5h5M11.5 12h5" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  close: <path d="M18 6 6 18M6 6l12 12" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  area: (
    <>
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z" />
      <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
    </>
  ),
  more: (
    <>
      <circle cx="5.5" cy="12" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="18.5" cy="12" r="1.3" fill="currentColor" stroke="none" />
    </>
  ),
  calendars: (
    <>
      <path d="m12 4 9 4.5-9 4.5-9-4.5z" />
      <path d="m3 12.5 9 4.5 9-4.5M3 16.5 12 21l9-4.5" />
    </>
  ),
  smile: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9.5 9.5h.01M14.5 9.5h.01" />
    </>
  ),
  repeat: <path d="M17 3l3 3-3 3M4 12V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 12v3a3 3 0 0 1-3 3H4" />,
  flag: <path d="M5 21V4M5 4h11l-2 4 2 4H5" />,
  checklist: <path d="M4 6.5l1.5 1.5L8.5 5M4 12.5l1.5 1.5 3-3M4 18.5 5.5 20l3-3M11.5 6.5H20M11.5 12.5H20M11.5 18.5H20" />,
  grip: (
    <>
      <circle cx="9" cy="6" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="15" cy="6" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="9" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="15" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="9" cy="18" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="15" cy="18" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  restore: <path d="M4 9h11a5 5 0 0 1 0 10H9M4 9l4-4M4 9l4 4" />,
  heading: <path d="M4 7h16M4 12h10M4 17h7" />,
  project: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 8.5v7M8.5 12h7" />
    </>
  ),
  star: <path d="m12 3.5 2.6 5.3 5.9.85-4.25 4.15 1 5.85L12 16.9l-5.25 2.75 1-5.85L3.5 9.65l5.9-.85Z" />,
  sunrise: <path d="M5 18h14M8 15a4 4 0 0 1 8 0M12 4v3M5.6 8.6l1.4 1.4M18.4 8.6 17 10M3 13h2M19 13h2" />,
  'next-week': (
    <>
      <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
      <path d="M3.5 10h17M10 15h5M13 13l2 2-2 2" />
    </>
  ),
  box: <path d="M4 8h16v10.5A1.5 1.5 0 0 1 18.5 20h-13A1.5 1.5 0 0 1 4 18.5ZM3 4.5h18V8H3ZM10 12h4" />,
  notes: <path d="M6 3.5h8.5L19 8v12.5H6ZM14 3.5V8h5M9 12h7M9 16h5" />,
  'sign-out': <path d="M10 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9" />,
  text: <path d="M5 6.5V5h14v1.5M12 5v14M9.5 19h5" />,
  sidebar: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
      <path d="M9.5 5v14M6 9h1M6 12h1" />
    </>
  ),
  'note-plus': <path d="M14 3.5H6v17h12V7.5ZM14 3.5v4h4M12 11v6M9 14h6" />,
  share: <path d="M12 3.5v11M8 7.5l4-4 4 4M7 11H5.5v9h13v-9H17" />,
  download: <path d="M12 4v11M8 11l4 4 4-4M5 19h14" />,
  'heading-1': <path d="M4 6v12M12 6v12M4 12h8M17 10l2.5-2v10" />,
  'heading-2': <path d="M4 6v12M12 6v12M4 12h8M16.5 10a2.5 2.5 0 0 1 5 0c0 2.5-5 4.5-5 8h5" />,
  'heading-3': <path d="M4 6v12M12 6v12M4 12h8M16.5 8h4.5l-2.5 3.5a2.75 2.75 0 1 1-2.5 4.5" />,
  list: <path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" />,
  'list-numbered': <path d="M10 6.5h10M10 12h10M10 17.5h10M4 5h1.5v4M4 9h3M4 15.5a1.5 1.5 0 0 1 3 0c0 1.5-3 2-3 3.5h3" />,
  quote: <path d="M5 6v12M9 8h10M9 12h10M9 16h6" />,
  code: <path d="m8.5 7.5-5 4.5 5 4.5M15.5 7.5l5 4.5-5 4.5M13.5 5l-3 14" />,
  divider: <path d="M4 12h16M8 7h8M8 17h8" />,
}

export function Icon({
  name,
  size = 18,
  strokeWidth = 1.7,
}: {
  name: IconName
  size?: number
  strokeWidth?: number
}) {
  return (
    <svg
      aria-hidden="true"
      className="icon"
      fill="none"
      height={size}
      strokeWidth={strokeWidth}
      viewBox="0 0 24 24"
      width={size}
    >
      {paths[name]}
    </svg>
  )
}
