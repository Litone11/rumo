import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  minimize: () => ipcRenderer.send('window:minimize'),
  toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
  close: () => ipcRenderer.send('window:close'),
  shareNote: (title: string, markdown: string) => ipcRenderer.invoke('note:share', title, markdown),
  exportNote: (title: string, markdown: string) => ipcRenderer.invoke('note:export', title, markdown),
  showMenu: (items: unknown) => ipcRenderer.invoke('menu:show', items),
  shareText: (text: string) => ipcRenderer.invoke('text:share', text),
  onNewTask: (callback: () => void) => {
    const handler = () => callback()
    ipcRenderer.on('action:new-task', handler)
    return () => {
      ipcRenderer.removeListener('action:new-task', handler)
    }
  },
})
