// The choices behind the test copy (scripts/test-copy.mjs), without touching any file.
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path'
import { isInside } from '../src/main/lib/testFolder.ts'

/** From every imported folder at least this many clips come along. */
export const MIN_PER_FOLDER = 5
/** At least this many clips with a separate audio file, when there are that many. */
export const MIN_WITH_AUDIO = 10

/** Compare paths the way the system does: Windows does not mind capitals. */
export const samePathKey = (path) => (process.platform === 'win32' ? path.toLowerCase() : path)

/**
 * Which clips go into the test copy. Gives the keys. Every clip of a project, something from every
 * folder and some clips with their own audio file come first; the rest of the count is filled with
 * tagged or rated clips and other clips in turn, newest first.
 *
 * records: the files from the index, only those that can be copied.
 */
export function pickClips(records, userData, count) {
  const clips = new Map()
  for (const r of records) {
    let clip = clips.get(r.key)
    if (!clip) {
      clip = { key: r.key, date: r.date, audio: false, folders: new Set() }
      clips.set(r.key, clip)
    }
    clip.date = Math.min(clip.date, r.date)
    clip.audio ||= !!r.audioPath
    clip.folders.add(r.folderId)
  }
  const newest = [...clips.values()].sort((a, b) => b.date - a.date || (a.key < b.key ? -1 : 1))
  const chosen = new Set()

  for (const project of userData.projects ?? [])
    for (const key of project.clipKeys ?? []) if (clips.has(key)) chosen.add(key)

  const atLeast = (wanted, matches) => {
    let have = newest.filter((c) => matches(c) && chosen.has(c.key)).length
    for (const clip of newest) {
      if (have >= wanted) break
      if (chosen.has(clip.key) || !matches(clip)) continue
      chosen.add(clip.key)
      have++
    }
  }
  for (const folderId of new Set(records.map((r) => r.folderId)))
    atLeast(MIN_PER_FOLDER, (c) => c.folders.has(folderId))
  atLeast(MIN_WITH_AUDIO, (c) => c.audio)

  const isMarked = (clip) => {
    const u = userData.clips?.[clip.key]
    return !!u && ((u.tags?.length ?? 0) > 0 || u.rating > 0)
  }
  const rest = newest.filter((c) => !chosen.has(c.key))
  const pools = [rest.filter(isMarked), rest.filter((c) => !isMarked(c))]
  for (let turn = 0; chosen.size < count && pools.some((p) => p.length); turn++) {
    const clip = (pools[turn % 2].length ? pools[turn % 2] : pools[(turn + 1) % 2]).shift()
    chosen.add(clip.key)
  }
  return chosen
}

/** A name that can be used for a folder on any system. */
function safeName(name) {
  return (
    name
      // eslint-disable-next-line no-control-regex
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
      .replace(/[. ]+$/, '')
      .trim()
  )
}

/**
 * The folder under clips/ for every imported folder, by folder id. Names that were given before stay
 * the same, so a repair finds its files again.
 */
export function folderDirNames(folders, previous = {}) {
  const names = { ...previous }
  const taken = new Set(Object.values(names).map((n) => n.toLowerCase()))
  for (const folder of folders) {
    if (names[folder.id]) continue
    const base = safeName(basename(folder.path)) || safeName(folder.name ?? '') || 'Folder'
    let name = base
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base} (${n})`
    names[folder.id] = name
    taken.add(name.toLowerCase())
  }
  return names
}

/** The imported folders as the test app gets them: every one points into the test folder. */
export function testFolders(folders, names, clipsDir) {
  return folders.map((f) => ({ ...f, path: join(clipsDir, names[f.id]) }))
}

/**
 * What to copy for the chosen clips: every copy of each one, with its audio file. Targets are
 * relative to clips/ and keep the subfolders of the original.
 */
export function planFiles(records, keys, folders, names) {
  const byId = new Map(folders.map((f) => [f.id, f]))
  const plan = new Map()
  for (const record of records) {
    const folder = byId.get(record.folderId)
    if (!folder || !keys.has(record.key)) continue
    for (const source of [record.path, record.audioPath]) {
      if (!source) continue
      const inFolder = relative(folder.path, source)
      // A file that is not in its folder has no place in the copy.
      if (!inFolder || isAbsolute(inFolder) || inFolder.split(sep)[0] === '..') continue
      const target = join(names[folder.id], inFolder)
      plan.set(samePathKey(target), { source, target })
    }
  }
  return [...plan.values()]
}

/** Dates on some drives are only kept to 2 seconds. */
const DATE_SLACK_MS = 2000

/**
 * What it takes to make clips/ what it should be again. Compares by path, size and date, because a
 * copy that was cut off can already have its full size.
 *
 * wanted: { target, size, mtimeMs }. found: files and links in clips/, the same plus link.
 */
export function repairPlan(wanted, found) {
  const expected = new Map(wanted.map((w) => [samePathKey(w.target), w]))
  const fine = new Set()
  const remove = []
  for (const file of found) {
    const key = samePathKey(file.target)
    const want = expected.get(key)
    const same =
      want &&
      !file.link &&
      file.size === want.size &&
      Math.abs(file.mtimeMs - want.mtimeMs) <= DATE_SLACK_MS
    if (same) fine.add(key)
    else remove.push(file.target)
  }
  return { remove, restore: wanted.filter((w) => !fine.has(samePathKey(w.target))) }
}

/**
 * Why this may not be the test folder, or null when it may. All paths are real paths.
 *
 * keepOut: { label, path } of the places the test folder may not be in or around.
 */
export function testFolderProblem({ root, keepOut, isFile, entries, hasMarker }) {
  if (dirname(root) === root) return 'it is a whole drive'
  for (const { label, path } of keepOut) {
    if (isInside(path, root)) return `it is inside ${label} (${path})`
    if (isInside(root, path)) return `it contains ${label} (${path})`
  }
  if (isFile) return 'it is a file'
  if (entries.length > 0 && !hasMarker) return 'it is not empty and was not made by this command'
  return null
}
