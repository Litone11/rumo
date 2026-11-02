import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  minimize: () => ipcRenderer.send('window:minimize'),
  toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
  close: () => ipcRenderer.send('window:close'),
  onNewTask: (callback: () => void) => {
    const handler = () => callback()
    ipcRenderer.on('action:new-task', handler)
    return () => {
      ipcRenderer.removeListener('action:new-task', handler)
    }
  },
})
