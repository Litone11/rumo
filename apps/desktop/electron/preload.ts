import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  onNewTask: (callback: () => void) => {
    const handler = () => callback()
    ipcRenderer.on('action:new-task', handler)
    return () => {
      ipcRenderer.removeListener('action:new-task', handler)
    }
  },
})
