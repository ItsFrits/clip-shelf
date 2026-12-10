import { BrowserWindow, app, dialog, ipcMain, nativeImage, shell } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import icon from '../../resources/icon.png?asset'
import type { MontageExport } from '../shared/api'
import { buildMontage } from '../shared/montage'
import { safeUrl, type ProjectPlaces, type PublishPlan } from '../shared/projects'
import type { ApiEventName, ApiEvents, ProjectStatus, Snapshot } from '../shared/types'
import { TITLE_BAR_HEIGHT, titleBarColors } from '../shared/uiPrefs'
import { mkdirSync } from 'fs'
import { logLine } from './log'
import { makeReveal } from './lib/reveal'
import { mayChangeFile } from './lib/testFolder'
import type { Library } from './library'
import type { Updater } from './updater'
import type { UserDataStore } from './userData'

interface IpcContext {
  library: Library
  user: UserDataStore
  updater: Updater
  getWindow: () => BrowserWindow | null
  logDir: string
  /** The folder of the test copy, or null in the normal app. */
  testRoot: string | null
}

/** Send an event to the window. */
export function makeEmitter(getWindow: () => BrowserWindow | null) {
  return <E extends ApiEventName>(event: E, payload: ApiEvents[E]): void => {
    const win = getWindow()
    if (win && !win.isDestroyed()) win.webContents.send('evt:' + event, payload)
  }
}

export function registerIpc(ctx: IpcContext): void {
  const { library, user, updater, getWindow, logDir, testRoot } = ctx
  const emit = makeEmitter(getWindow)
  // The handlers name their own argument types, so the arguments are passed on as they come in.
  const handle = (name: string, fn: (...args: never[]) => unknown): void => {
    ipcMain.handle('api:' + name, (_e, ...args) => fn(...(args as never[])))
  }

  handle('getSnapshot', (): Snapshot => ({
    folders: library.folderInfos(),
    clips: library.allClips(),
    user: user.data,
    app: {
      version: app.getVersion(),
      platform: process.platform,
      packaged: app.isPackaged,
      testCopy: testRoot !== null
    },
    update: updater.current
  }))

  handle('pickFolder', async () => {
    const win = getWindow()
    const opts = { title: 'Choose a folder with clips', properties: ['openDirectory' as const] }
    const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    return res.canceled || res.filePaths.length === 0 ? null : res.filePaths[0]
  })
  handle('addFolder', (cfg) => library.addFolder(cfg))
  handle('updateFolder', (id, patch) => library.updateFolder(id, patch))
  handle('removeFolder', (id) => library.removeFolder(id))
  handle('rescan', (id) => library.rescan(id))
  handle('openFolder', async (id: string) => {
    const folder = user.data.folders.find((f) => f.id === id)
    return !!folder && (await shell.openPath(folder.path)) === ''
  })

  handle('patchClips', (keys, patch) => user.patchClips(keys, patch))
  handle('createTag', (name) => user.createTag(name))
  handle('renameTag', (id, name) => {
    user.renameTag(id, name)
    emit('user:replaced', user.data)
  })
  handle('updateTag', (id, patch) => user.updateTag(id, patch))
  handle('deleteTag', (id) => {
    user.deleteTag(id)
    emit('user:replaced', user.data)
  })
  handle('mergeTags', (sources, target) => {
    user.mergeTags(sources, target)
    emit('user:replaced', user.data)
  })
  handle('updateSettings', (patch) => {
    user.updateSettings(patch)
    if (patch && 'ignorePatterns' in patch) library.rescan()
  })

  handle('createProject', (name) => {
    const project = user.createProject(name)
    emit('user:replaced', user.data)
    return project
  })
  handle('renameProject', (id, name) => {
    user.renameProject(id, name)
    emit('user:replaced', user.data)
  })
  handle('deleteProject', (id) => {
    user.deleteProject(id)
    emit('user:replaced', user.data)
  })
  handle('duplicateProject', (id) => {
    const copy = user.duplicateProject(id)
    emit('user:replaced', user.data)
    return copy
  })
  handle('addToProject', (id, keys) => {
    user.addToProject(id, keys)
    emit('user:replaced', user.data)
  })
  handle('removeFromProject', (id, keys) => {
    user.removeFromProject(id, keys)
    emit('user:replaced', user.data)
  })

  handle('restoreToProject', (id: string, before: ProjectPlaces, keys: string[]) => {
    user.restoreToProject(id, before, keys)
    emit('user:replaced', user.data)
  })

  handle('setProjectOrder', (id, order) => {
    user.setProjectOrder(id, order)
    emit('user:replaced', user.data)
  })
  handle(
    'updateProject',
    (id: string, patch: { status?: ProjectStatus; link?: string; notes?: string }) => {
      user.updateProject(id, patch)
      emit('user:replaced', user.data)
    }
  )
  handle('publishProject', (id: string, plan: PublishPlan) => {
    const created = user.publishProject(id, plan)
    emit('user:replaced', user.data)
    return created?.id ?? null
  })
  handle('exportMontage', async (id: string): Promise<MontageExport | null> => {
    const project = user.data.projects.find((p) => p.id === id)
    if (!project) return null
    const { montage, unplaced, unreachable } = buildMontage(
      project,
      user.data.clips,
      user.data.tags,
      (key) => {
        const clip = library.getClip(key)
        const file = library.primaryPath(key)
        if (!clip || !file || !existsSync(file)) return null
        const audio = library.auxPath(key)
        return {
          file,
          audioFile: audio && existsSync(audio) ? audio : null,
          durationMs: clip.durationMs,
          fps: clip.fps
        }
      }
    )
    const result = { clips: montage.clips.length, unplaced, unreachable }
    if (result.clips === 0) return result
    const win = getWindow()
    const opts = {
      title: 'Export for montage',
      defaultPath: `${project.name.replace(/[<>:"/\\|?*]/g, '-')} montage.json`,
      filters: [{ name: 'JSON', extensions: ['json'] }]
    }
    const res = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
    if (res.canceled || !res.filePath) return null
    writeFileSync(res.filePath, JSON.stringify(montage, null, 2))
    return result
  })
  handle('openLink', (url: string) => {
    const safe = safeUrl(String(url))
    if (safe) void shell.openExternal(safe)
  })
  handle('setProjectPicks', (id: string, skipped: string[], sent: string[]) => {
    user.setProjectPicks(id, skipped, sent)
    emit('user:replaced', user.data)
  })

  handle('prepareAudio', (key) => library.prepareAudio(key))
  const reveal = makeReveal(
    (p) => shell.showItemInFolder(p),
    existsSync,
    process.platform === 'win32'
  )
  handle('showInFolder', (key) => {
    const p = library.primaryPath(key)
    if (p) reveal(p)
  })
  handle('trashClips', async (keys: string[]) => {
    const res = await library.trashClips(
      keys,
      (p) => shell.trashItem(p),
      (p) => mayChangeFile(testRoot, p)
    )
    // A clip that is really gone (not just on an offline drive) also leaves its projects.
    const gone = keys.filter((k) => !library.getClip(k))
    if (gone.length > 0 && user.removeClipsFromProjects(gone)) emit('user:replaced', user.data)
    return res
  })

  handle('exportBackup', async () => {
    const win = getWindow()
    const name = `clip-shelf-backup-${new Date().toISOString().slice(0, 10)}.json`
    const opts = {
      title: 'Save backup',
      defaultPath: name,
      filters: [{ name: 'JSON', extensions: ['json'] }]
    }
    const res = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
    if (res.canceled || !res.filePath) return null
    user.exportTo(res.filePath)
    return res.filePath
  })
  handle('importBackup', async () => {
    const win = getWindow()
    const opts = {
      title: 'Restore backup',
      properties: ['openFile' as const],
      filters: [{ name: 'JSON', extensions: ['json'] }]
    }
    const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    if (res.canceled || res.filePaths.length === 0) return false
    const ok = user.importFromJson(readFileSync(res.filePaths[0], 'utf8'))
    if (ok) emit('user:replaced', user.data)
    return ok
  })

  handle('checkForUpdates', () => updater.check())
  handle('installUpdate', () => updater.install())

  handle('openLogsFolder', async () => {
    mkdirSync(logDir, { recursive: true })
    await shell.openPath(logDir)
  })
  // Errors from the window. Capped in size so a runaway loop cannot fill the disk.
  ipcMain.on('api:logError', (_e, message: unknown) => {
    if (typeof message === 'string') logLine('error', '[window] ' + message.slice(0, 2000))
  })

  // Keeps the system title bar buttons in step with a dark layer over the page.
  let titleDim = 0
  let titleTimer: ReturnType<typeof setInterval> | undefined
  ipcMain.on('api:setTitleBarDim', (_e, alpha: unknown, fadeMs: unknown) => {
    const win = getWindow()
    if (
      !win ||
      win.isDestroyed() ||
      process.platform === 'darwin' ||
      typeof win.setTitleBarOverlay !== 'function'
    )
      return
    const target =
      typeof alpha === 'number' && Number.isFinite(alpha) ? Math.min(1, Math.max(0, alpha)) : 0
    const duration =
      typeof fadeMs === 'number' && Number.isFinite(fadeMs)
        ? Math.min(1000, Math.max(0, fadeMs))
        : 0
    const apply = (a: number): void => {
      titleDim = a
      try {
        win.setTitleBarOverlay({ ...titleBarColors(a), height: TITLE_BAR_HEIGHT })
      } catch {
        /* the window is closing */
      }
    }
    if (titleTimer) clearInterval(titleTimer)
    if (duration === 0) return apply(target)
    const from = titleDim
    const start = Date.now()
    titleTimer = setInterval(() => {
      const t = Math.min(1, (Date.now() - start) / duration)
      apply(from + (target - from) * t)
      if (t >= 1 && titleTimer) clearInterval(titleTimer)
    }, 16)
  })

  ipcMain.on('api:prioritizeThumbs', (_e, keys: string[]) => {
    if (Array.isArray(keys)) library.prioritize(keys)
  })

  // The renderer calls this from a dragstart event. Dropping the files on a video editor imports them.
  ipcMain.on('api:startDrag', (e, keys: string[]) => {
    if (!Array.isArray(keys)) return
    const files: string[] = []
    for (const key of keys.slice(0, 500)) {
      const video = library.primaryPath(key)
      if (!video) continue
      files.push(video)
      if (user.data.settings.dragIncludeAudio) {
        const aux = library.auxPath(key)
        if (aux) files.push(aux)
      }
    }
    if (files.length === 0) return
    const thumb = library.thumbPath(keys[0])
    let img = thumb ? nativeImage.createFromPath(thumb) : nativeImage.createEmpty()
    if (img.isEmpty()) img = nativeImage.createFromPath(icon)
    e.sender.startDrag({ file: files[0], files, icon: img.resize({ width: 128 }) })
  })
}
