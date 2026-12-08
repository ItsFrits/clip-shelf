import { type Stats, promises as fsp, realpathSync, watch } from 'fs'
import { join, sep } from 'path'
import { isAudioFile, isVideoFile } from './scanner'
import { watchTree } from './treeWatch'

/*
 * Watches one folder with a single watch of the operating system, subfolders included. Linux has no
 * such watch, there it is one per folder (treeWatch.ts).
 *
 * Do not watch files one by one. On Windows such a watch is really a watch on the whole folder, so
 * with thousands of clips every change is delivered thousands of times, on the thread that also
 * moves the window.
 */

export interface FolderWatcherOptions {
  includeSubfolders: boolean
  /** How long a file must stay unchanged before it is reported, in ms. */
  settleMs: number
  ignore: (name: string) => boolean
  /**
   * A video or audio file appeared or changed and is done being written (exists is true), or
   * something is gone: a file, or a whole subfolder (exists is false).
   */
  onChange: (path: string, exists: boolean) => void
  /** The system could not keep up and dropped changes, so the folder has to be read again. */
  onLost: () => void
  onError: (err: unknown) => void
}

export interface FolderWatcher {
  /** Only set where watches are made folder by folder: resolves when they are all in place. */
  ready?: Promise<void>
  close: () => void
}

interface FileState {
  size: number
  mtimeMs: number
}

/** After dropped changes the folder is read once it is quiet, but never later than this. */
const LOST_MAX_WAIT_MS = 30_000

/** Whether the system can watch a folder with all its subfolders in one go. */
const HAS_RECURSIVE_WATCH = process.platform === 'win32' || process.platform === 'darwin'

const isMediaFile = (path: string): boolean => isVideoFile(path) || isAudioFile(path)

/** Null when there is nothing at this path. Throws when that cannot be told, for example a locked file. */
async function look(path: string): Promise<Stats | null> {
  try {
    return await fsp.stat(path)
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code
    if (code === 'ENOENT' || code === 'ENOTDIR') return null
    throw err
  }
}

/** Throws when the folder cannot be watched at all. */
export function watchFolder(root: string, opts: FolderWatcherOptions): FolderWatcher {
  /** Files that are still being written, with the timer that looks at them again. */
  const waiting = new Map<string, NodeJS.Timeout>()
  const interval = Math.min(500, Math.max(50, Math.round(opts.settleMs / 2)))
  let lostSince = 0
  let lostTimer: NodeJS.Timeout | null = null
  let closed = false

  const stopWaiting = (path: string): void => {
    clearTimeout(waiting.get(path))
    waiting.delete(path)
  }

  const report = (path: string, exists: boolean): void => {
    stopWaiting(path)
    opts.onChange(path, exists)
  }

  /** Look at a file again until it has stopped changing. */
  const waitFor = (path: string, last: FileState, since: number): void => {
    const timer = setTimeout(async () => {
      let now: Stats | null | undefined
      try {
        now = await look(path)
      } catch {
        now = undefined
      }
      // Closed, or the file was reported or waited for again while we were looking.
      if (closed || waiting.get(path) !== timer) return
      if (now === undefined) return waitFor(path, last, Date.now())
      if (!now) return report(path, false)
      const same = now.size === last.size && now.mtimeMs === last.mtimeMs
      if (same && Date.now() - since >= opts.settleMs) report(path, true)
      else waitFor(path, now, same ? since : Date.now())
    }, interval)
    waiting.set(path, timer)
  }

  /** `appeared` is true for something new, removed or renamed, and false for a change of content. */
  const check = async (path: string, appeared: boolean): Promise<void> => {
    // A file that is being written reports many changes, the wait for it covers those.
    if (!appeared && waiting.has(path)) return
    let found: Stats | null
    try {
      found = await look(path)
    } catch {
      if (!closed && isMediaFile(path) && !waiting.has(path))
        waitFor(path, { size: -1, mtimeMs: -1 }, Date.now())
      return
    }
    if (closed) return
    if (!found) report(path, false)
    else if (found.isDirectory()) {
      // A folder that is moved in does not report the files in it, so look inside.
      if (appeared && opts.includeSubfolders) await walk(path)
    } else if (found.isFile() && isMediaFile(path) && !waiting.has(path)) {
      waitFor(path, found, Date.now())
    }
  }

  const walk = async (dir: string): Promise<void> => {
    let entries
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      if (closed) return
      if (opts.ignore(e.name)) continue
      const full = join(dir, e.name)
      if (e.isDirectory()) await walk(full)
      else if (e.isFile() && isMediaFile(e.name)) await check(full, true)
    }
  }

  const armLost = (): void => {
    if (lostTimer) clearTimeout(lostTimer)
    const left = lostSince + LOST_MAX_WAIT_MS - Date.now()
    lostTimer = setTimeout(
      () => {
        lostTimer = null
        lostSince = 0
        opts.onLost()
      },
      Math.max(0, Math.min(opts.settleMs, left))
    )
  }

  const onEvent = (event: string, filename: string | null): void => {
    if (closed) return
    if (!filename) {
      lostSince ||= Date.now()
      armLost()
      return
    }
    if (lostSince) armLost()
    const parts = filename.split(sep)
    if (parts.some((p) => opts.ignore(p))) return
    void check(join(root, ...parts), event === 'rename')
  }
  const onError = (err: unknown): void => {
    if (!closed) opts.onError(err)
  }

  // The real path avoids trouble with short (8.3) names, the paths we report use the configured one.
  const real = realpathSync.native(root)
  let system: { ready?: Promise<void>; close: () => void }
  if (opts.includeSubfolders && !HAS_RECURSIVE_WATCH) {
    system = watchTree(real, opts.ignore, onEvent, onError)
  } else {
    const watcher = watch(real, { recursive: opts.includeSubfolders }, (event, filename) =>
      onEvent(event, filename?.toString() ?? null)
    )
    watcher.on('error', onError)
    system = watcher
  }

  return {
    ready: system.ready,
    close: () => {
      closed = true
      for (const timer of waiting.values()) clearTimeout(timer)
      waiting.clear()
      if (lostTimer) clearTimeout(lostTimer)
      system.close()
    }
  }
}
