// What the Electron preload script exposes to the page (see electron/preload.ts)
export {}

declare global {
  interface Window {
    electronAPI?: {
      onNewTask: (callback: () => void) => () => void
    }
  }
}
