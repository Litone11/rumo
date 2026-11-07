// What the Electron preload script exposes to the page (see electron/preload.ts)
export {}

declare global {
  interface Window {
    electronAPI?: {
      platform: string
      minimize: () => void
      toggleMaximize: () => void
      close: () => void
      /** macOS only: the share sheet with the note as a .md file */
      shareNote: (title: string, markdown: string) => Promise<void>
      /** a save dialog for the note as a .md file */
      exportNote: (title: string, markdown: string) => Promise<void>
      /** a native menu at the pointer: the id of what was chosen, or null */
      showMenu: (items: ({ id: string; label: string } | { separator: true })[]) => Promise<string | null>
      /** macOS only: the share sheet with some text */
      shareText: (text: string) => Promise<void>
      onNewTask: (callback: () => void) => () => void
    }
  }
}
