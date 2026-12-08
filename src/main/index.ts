import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import { BrowserWindow, app, shell } from 'electron'
import { mkdirSync } from 'fs'
import { join } from 'path'
import iconIco from '../../resources/icon.ico?asset'
import iconPng from '../../resources/icon.png?asset'
import { makeEmitter, registerIpc } from './ipc'
import { testRootFromEnv } from './lib/testFolder'
import { Library } from './library'
import { handleClipProtocol, registerClipScheme } from './protocol'
import { TITLE_BAR_HEIGHT, titleBarColors } from '../shared/uiPrefs'
import { createMediaTools } from './tools'
import { initLogging, logLine } from './log'
import { loadWindowState, trackWindowState } from './windowState'
import { Updater } from './updater'
import { UserDataStore } from './userData'

registerClipScheme()

// The test copy (npm run dev:test) has data of its own. This comes before the single instance lock,
// which belongs to the data folder, so the test copy can run next to the installed app.
const testRoot = testRootFromEnv(process.env, app.isPackaged)
if (testRoot) {
  const testData = join(testRoot, 'data')
  mkdirSync(testData, { recursive: true })
  app.setPath('userData', testData)
}
const TITLE = testRoot ? 'Clip Shelf TEST' : 'Clip Shelf'

let mainWindow: BrowserWindow | null = null
let library: Library | null = null
let user: UserDataStore | null = null

const MIN_SIZE = { width: 1100, height: 700 }
/** The test copy has a red icon. It only runs from the source, so the file is read from there. */
const testIcon = (): string => join(app.getAppPath(), 'build', 'icon-test.ico')

function createWindow(): BrowserWindow {
  const stateFile = join(app.getPath('userData'), 'window-state.json')
  const state = loadWindowState(stateFile, { width: 1600, height: 900 }, MIN_SIZE)
  const win = new BrowserWindow({
    width: state.width,
    height: state.height,
    ...(state.x !== undefined && state.y !== undefined ? { x: state.x, y: state.y } : {}),
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    show: false,
    backgroundColor: '#0E1014',
    autoHideMenuBar: true,
    title: TITLE,
    // On Windows the .ico, which has a simpler drawing for the small places like the taskbar.
    icon: process.platform === 'win32' ? (testRoot ? testIcon() : iconIco) : iconPng,
    // The top bar of the app doubles as the title bar. Windows still draws the minimize, maximize and
    // close buttons (so snap layouts and keyboard shortcuts keep working), in the colours of the bar.
    ...(process.platform === 'darwin'
      ? {}
      : {
          titleBarStyle: 'hidden' as const,
          titleBarOverlay: { ...titleBarColors(0), height: TITLE_BAR_HEIGHT }
        }),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  if (state.maximized) win.maximize()
  // The page has its own title, which would take the TEST off again.
  if (testRoot) win.on('page-title-updated', (e) => e.preventDefault())
  trackWindowState(win, stateFile)
  win.on('ready-to-show', () => win.show())
  // The side buttons of the mouse (Windows reports them as app commands).
  win.on('app-command', (_e, command) => {
    if (command === 'browser-backward') win.webContents.send('evt:nav:step', -1)
    else if (command === 'browser-forward') win.webContents.send('evt:nav:step', 1)
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== win.webContents.getURL()) e.preventDefault()
  })
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return win
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  void app.whenReady().then(async () => {
    electronApp.setAppUserModelId('com.itsfrits.clipshelf')
    // A taskbar button of its own, so the test copy never shares one with npm run dev.
    if (testRoot) app.setAppUserModelId('com.itsfrits.clipshelf.test')
    app.on('browser-window-created', (_, w) => optimizer.watchWindowShortcuts(w))

    const dataDir = app.getPath('userData')
    const logDir = join(dataDir, 'logs')
    initLogging(
      logDir,
      `Clip Shelf ${app.getVersion()} started (${process.platform} ${process.arch}, Electron ${process.versions.electron}, ${app.isPackaged ? 'installed' : 'development'}${testRoot ? ', test copy' : ''})`
    )
    const cacheDir = join(dataDir, 'clip-cache')
    const getWindow = (): BrowserWindow | null => mainWindow
    const emit = makeEmitter(getWindow)

    user = new UserDataStore(join(dataDir, 'userdata.json'))
    user.autoBackup(join(dataDir, 'backups'))

    library = new Library({
      user,
      indexFile: join(dataDir, 'index.json'),
      thumbDir: join(cacheDir, 'thumbs'),
      audioDir: join(cacheDir, 'audio'),
      tools: createMediaTools(),
      emit
    })

    const updater = new Updater((status) => emit('updater:status', status))
    handleClipProtocol(library)
    registerIpc({ library, user, updater, getWindow, logDir, testRoot })

    mainWindow = createWindow()
    mainWindow.on('closed', () => {
      mainWindow = null
    })
    mainWindow.webContents.on('render-process-gone', (_e, details) =>
      logLine('error', `The window crashed: ${details.reason} (code ${details.exitCode})`)
    )
    mainWindow.on('unresponsive', () => logLine('warn', 'The window stopped responding.'))
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createWindow()
        mainWindow.on('closed', () => {
          mainWindow = null
        })
      }
    })

    updater.init()
    await library.start()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('before-quit', () => {
    library?.dispose()
    user?.flush()
  })
}
