// What the Electron preload script exposes to the page (see electron/preload.ts)
export {}

declare global {
  interface Window {
    electronAPI?: {
      platform: string
      minimize: () => void
      toggleMaximize: () => void
      close: () => void
      isMaximized: () => Promise<boolean>
      onMaximizedChange: (callback: (maximized: boolean) => void) => () => void
      onNewTask: (callback: () => void) => () => void
    }
  }
}
