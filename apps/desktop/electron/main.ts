import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, shell, ShareMenu } from 'electron'
import { writeFile } from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged

let mainWindow: BrowserWindow | null = null

// The translucent frame: the sidebar vibrancy on macOS, Mica on Windows 11.
// Off macOS there are no native window buttons: the page draws traffic lights
// like the Mac's, in the same place (WindowControls.tsx), driven by the IPC below.
const platformWindowOptions: Electron.BrowserWindowConstructorOptions =
  process.platform === 'darwin'
    ? {
        titleBarStyle: 'hiddenInset',
        trafficLightPosition: { x: 18, y: 18 },
        vibrancy: 'sidebar',
        visualEffectState: 'active',
        transparent: true,
      }
    : {
        titleBarStyle: 'hidden',
        backgroundMaterial: 'mica',
      }

ipcMain.on('window:minimize', () => mainWindow?.minimize())
ipcMain.on('window:toggle-maximize', () => {
  if (mainWindow?.isMaximized()) mainWindow.unmaximize()
  else mainWindow?.maximize()
})
ipcMain.on('window:close', () => mainWindow?.close())

// ─── A note as a .md file ───────────────────────────────────

const fileNameFor = (title: string) => (title.replace(/[\\/:*?"<>|]/g, '-').trim() || 'Untitled').slice(0, 100)

/** The macOS share sheet (AirDrop, Mail, Messages…) with the note as a .md file */
ipcMain.handle('note:share', async (_event, title: string, markdown: string) => {
  if (process.platform !== 'darwin' || !mainWindow) return
  const file = path.join(app.getPath('temp'), `${fileNameFor(title)}.md`)
  await writeFile(file, markdown, 'utf8')
  new ShareMenu({ filePaths: [file] }).popup({ window: mainWindow })
})

/** Saves the note as a .md file wherever the person picks */
ipcMain.handle('note:export', async (_event, title: string, markdown: string) => {
  if (!mainWindow) return
  const { filePath } = await dialog.showSaveDialog(mainWindow, {
    defaultPath: `${fileNameFor(title)}.md`,
    filters: [{ name: 'Markdown', extensions: ['md'] }],
  })
  if (filePath) await writeFile(filePath, markdown, 'utf8')
})

function createWindow() {
  // The UI is dark-only; keep the vibrancy material dark even in light mode
  nativeTheme.themeSource = 'dark'

  mainWindow = new BrowserWindow({
    width: 1120,
    height: 760,
    minWidth: 880,
    minHeight: 580,
    title: 'Rumo',
    ...platformWindowOptions,
    backgroundColor: '#00000000',
    hasShadow: true,
    webPreferences: {
      // CommonJS: Electron can't load an ESM preload from a Windows path
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
  })

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }

  // Open links in external browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  setupMenu()
}

function setupMenu() {
  const isMac = process.platform === 'darwin'
  const template: any = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about', label: 'Sobre o Rumo' },
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide', label: 'Ocultar Rumo' },
              { role: 'hideOthers', label: 'Ocultar Outros' },
              { role: 'unhide', label: 'Mostrar Todos' },
              { type: 'separator' },
              { role: 'quit', label: 'Sair do Rumo' },
            ],
          },
        ]
      : []),
    {
      label: 'Ficheiro',
      submenu: [
        {
          label: 'Nova Tarefa',
          accelerator: 'CmdOrCtrl+N',
          click: () => {
            mainWindow?.webContents.send('action:new-task')
          },
        },
        { type: 'separator' },
        isMac ? { role: 'close', label: 'Fechar Janela' } : { role: 'quit', label: 'Sair' },
      ],
    },
    {
      label: 'Editar',
      submenu: [
        { role: 'undo', label: 'Desfazer' },
        { role: 'redo', label: 'Refazer' },
        { type: 'separator' },
        { role: 'cut', label: 'Cortar' },
        { role: 'copy', label: 'Copiar' },
        { role: 'paste', label: 'Colar' },
        { role: 'selectAll', label: 'Selecionar Tudo' },
      ],
    },
    {
      label: 'Ver',
      submenu: [
        { role: 'reload', label: 'Recarregar' },
        { role: 'forceReload', label: 'Forçar Recarregamento' },
        { role: 'toggleDevTools', label: 'Ferramentas de Programador' },
        { type: 'separator' },
        { role: 'resetZoom', label: 'Tamanho Real' },
        { role: 'zoomIn', label: 'Aumentar Zoom' },
        { role: 'zoomOut', label: 'Diminuir Zoom' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Ecrã Completo' },
      ],
    },
    {
      label: 'Janela',
      submenu: [
        { role: 'minimize', label: 'Minimizar' },
        { role: 'zoom', label: 'Zoom' },
        ...(isMac
          ? [
              { type: 'separator' },
              { role: 'front', label: 'Trazer Todas Para a Frente' },
              { type: 'separator' },
              { role: 'window', label: 'Janela' },
            ]
          : [{ role: 'close', label: 'Fechar' }]),
      ],
    },
  ]

  const menu = Menu.buildFromTemplate(template)
  Menu.setApplicationMenu(menu)
}

app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
