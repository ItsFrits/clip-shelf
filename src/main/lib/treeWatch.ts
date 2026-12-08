import { type FSWatcher, promises as fsp, watch } from 'fs'
import { join, relative, sep } from 'path'

/*
 * Linux has no watch for a whole folder tree, and the recursive watch Node offers there watches every
 * single file. This keeps one watch per folder instead: the system reports the changes of the files in
 * a folder by itself.
 */

export interface TreeWatch {
  /** Resolves when every folder that was there at the start is watched. */
  ready: Promise<void>
  close: () => void
}

/** A subfolder that is gone again, or that we may not read, is left out. */
const SKIP = new Set(['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'])

const canSkip = (err: unknown): boolean => SKIP.has((err as NodeJS.ErrnoException).code ?? '')

/**
 * Reports like a recursive `fs.watch`: the kind of change and the path below `root`.
 * Throws when `root` itself cannot be watched.
 */
export function watchTree(
  root: string,
  ignore: (name: string) => boolean,
  onEvent: (event: string, filename: string | null) => void,
  onError: (err: unknown) => void
): TreeWatch {
  const watches = new Map<string, FSWatcher>()
  let closed = false

  const fail = (err: unknown): void => {
    if (!closed) onError(err)
  }

  /** Stop watching a folder and everything below it. */
  const drop = (dir: string): void => {
    const inside = dir + sep
    for (const [path, watcher] of watches) {
      if (path !== dir && !path.startsWith(inside)) continue
      watcher.close()
      watches.delete(path)
    }
  }

  const open = (dir: string): void => {
    const watcher = watch(dir, (event, name) => void handle(dir, event, name?.toString()))
    watcher.on('error', fail)
    watches.set(dir, watcher)
  }

  /** Watch the folders below a watched folder. Each is watched before it is read, so nothing slips by. */
  const openBelow = async (dir: string): Promise<void> => {
    let entries
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      if (e.isDirectory() && !ignore(e.name)) await add(join(dir, e.name))
    }
  }

  const add = async (dir: string): Promise<void> => {
    if (closed || watches.has(dir)) return
    try {
      open(dir)
    } catch (err) {
      if (canSkip(err)) return
      throw err
    }
    await openBelow(dir)
  }

  const handle = async (dir: string, event: string, name: string | undefined): Promise<void> => {
    if (closed) return
    if (!name) return onEvent(event, null)
    const path = join(dir, name)
    if (event === 'rename' && !ignore(name)) {
      // Something came, went or was renamed. An old watch would follow a folder to its new place.
      drop(path)
      try {
        // The folders are watched before the change is reported, so reading it afterwards misses nothing.
        if ((await fsp.lstat(path)).isDirectory()) await add(path)
      } catch (err) {
        if (!canSkip(err)) fail(err)
      }
    }
    if (!closed) onEvent(event, relative(root, path))
  }

  open(root)

  return {
    ready: openBelow(root).catch(fail),
    close: () => {
      closed = true
      for (const watcher of watches.values()) watcher.close()
      watches.clear()
    }
  }
}
