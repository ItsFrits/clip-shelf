// npm run dev:test: a copy of the data and some clips in a folder of its own, and the app on it.
// The real data folder and clip folders are only read. Windows only.
//
//   npm run dev:test                 put the test copy back to fresh and start
//   npm run dev:test -- --keep       start as it was left
//   npm run dev:test -- --new        throw the test copy away and pick clips again
//   npm run dev:test -- --count=100  how many clips to pick (default 300)
//   npm run dev:test -- --all        the whole library as hard links, for speed tests
//   npm run dev:test -- --dry-run    only tell what would happen
//
// CLIP_SHELF_TEST_DIR puts the test folder somewhere else.
import { spawn } from 'node:child_process'
import {
  chmodSync,
  constants,
  copyFileSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  statfsSync,
  unlinkSync,
  utimesSync,
  writeFileSync
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, parse, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { TEST_MARKER, isInside, mayChangeFile, realPath } from '../src/main/lib/testFolder.ts'
import {
  folderDirNames,
  pickClips,
  planFiles,
  repairPlan,
  samePathKey,
  testFolderProblem,
  testFolders
} from './test-copy-plan.mjs'

const FOLDER_NAME = 'Clip Shelf Test'
const DEFAULT_COUNT = 300
/** Room to leave free on the drive after copying. */
const SPARE_BYTES = 1024 ** 3
const MARKER_TEXT = `This folder is the test copy of Clip Shelf (npm run dev:test).
Everything in it is put back or thrown away by that command, so do not keep anything here.
`

/** A reason to stop that is worth reading, not a crash. */
export class Stop extends Error {}

export function parseArgs(argv) {
  const options = { keep: false, fresh: false, all: false, dryRun: false, count: undefined }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--keep') options.keep = true
    else if (arg === '--new') options.fresh = true
    else if (arg === '--all') options.all = true
    else if (arg === '--dry-run') options.dryRun = true
    else if (arg === '--count' || arg.startsWith('--count=')) {
      const value = Number(arg === '--count' ? argv[++i] : arg.slice('--count='.length))
      if (!Number.isInteger(value) || value < 1)
        throw new Stop('--count needs a whole number above 0.')
      options.count = value
    } else throw new Stop(`Unknown option: ${arg}`)
  }
  if (options.keep && options.fresh) throw new Stop('Choose --keep or --new, not both.')
  return options
}

const size = (bytes) =>
  bytes < 1024 ** 3 ? `${Math.ceil(bytes / 1024 ** 2)} MB` : `${(bytes / 1024 ** 3).toFixed(1)} GB`
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

function writeJson(file, data) {
  writeFileSync(file + '.tmp', JSON.stringify(data))
  renameSync(file + '.tmp', file)
}

function statOrNull(path) {
  try {
    return statSync(path)
  } catch {
    return null
  }
}

function isLink(path) {
  try {
    return lstatSync(path).isSymbolicLink()
  } catch {
    return false
  }
}

/** Remove something in the test folder. A link is removed itself, never what it points to. */
function remove(root, path) {
  const parent = realPath(dirname(path))
  if (!isInside(realPath(root), parent))
    throw new Stop(`Refused to remove ${path}: it is not inside the test folder.`)
  let info
  try {
    info = lstatSync(path)
  } catch {
    return
  }
  if (info.isSymbolicLink()) unlinkSync(path)
  else rmSync(path, { recursive: true, force: true })
}

/** Make sure a folder exists in the test folder and is a real folder, not a link to elsewhere. */
function ownFolder(root, path) {
  if (isLink(path)) remove(root, path)
  if (!mayChangeFile(root, path))
    throw new Stop(`Refused to use ${path}: it points outside the test folder.`)
  mkdirSync(path, { recursive: true })
}

/** Every file and link under a folder, without going through links. */
function listFiles(dir, prefix = '') {
  const files = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    const target = join(prefix, entry.name)
    if (entry.isDirectory()) files.push(...listFiles(path, target))
    else {
      const link = entry.isSymbolicLink()
      const { size, mtimeMs } = lstatSync(path)
      files.push({ target, link, size, mtimeMs })
    }
  }
  return files
}

/** Remove folders that are empty and not expected. */
function removeEmptyFolders(root, dir, keep, prefix = '') {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const path = join(dir, entry.name)
    const target = join(prefix, entry.name)
    removeEmptyFolders(root, path, keep, target)
    if (!keep.has(samePathKey(target)) && readdirSync(path).length === 0) remove(root, path)
  }
}

/** Whether the test app is open: it holds a lock file in its data folder (Windows). */
export function testAppIsOpen(dataDir) {
  try {
    unlinkSync(join(dataDir, 'lockfile'))
    return false
  } catch (err) {
    return err.code !== 'ENOENT'
  }
}

export function defaultRoot(all, folders) {
  // Not in AppData: some programs get a private AppData, and then there would be two test copies.
  if (!all) return join(homedir(), FOLDER_NAME)
  // Hard links only work on the drive that holds the files.
  const drives = [...new Set(folders.map((f) => parse(resolve(f.path)).root.toLowerCase()))]
  if (drives.length !== 1)
    throw new Stop(
      `--all needs every clip folder on one drive. Yours are on: ${drives.join(', ') || 'none'}`
    )
  return join(drives[0].toUpperCase(), FOLDER_NAME)
}

function checkTestFolder(root, realDataDir, repoDir, folders) {
  const info = statOrNull(root)
  const problem = testFolderProblem({
    root: realPath(root),
    keepOut: [
      { label: 'the real data folder', path: realPath(realDataDir) },
      { label: 'the repository', path: realPath(repoDir) },
      ...folders.map((f) => ({ label: 'a clip folder', path: realPath(f.path) }))
    ],
    isFile: !!info && !info.isDirectory(),
    entries: info?.isDirectory() ? readdirSync(root) : [],
    hasMarker: existsSync(join(root, TEST_MARKER))
  })
  if (problem) throw new Stop(`Cannot use ${root} as the test folder: ${problem}.`)
}

/** Choose the clips and note the size and date of every file that belongs to them. */
function makeManifest({ mode, count, userData, index, log }) {
  const folders = userData.folders
  const available = folders.filter((f) => statOrNull(f.path)?.isDirectory())
  for (const f of folders)
    if (!available.includes(f)) log(`Not available, so no clips from it: ${f.path}`)
  const names = folderDirNames(folders)
  const ids = new Set(available.map((f) => f.id))
  const records = Object.values(index.files).filter((r) => ids.has(r.folderId))
  const keys =
    mode === 'link' ? new Set(records.map((r) => r.key)) : pickClips(records, userData, count)

  const files = []
  const gone = []
  for (const file of planFiles(records, keys, folders, names)) {
    const info = statOrNull(file.source)
    if (info?.isFile()) files.push({ ...file, size: info.size, mtimeMs: info.mtimeMs })
    else gone.push(file.source)
  }
  if (gone.length) log(`${gone.length} files in the index are not there any more, skipped.`)
  return { v: 1, mode, folders: names, keys: [...keys], files }
}

/** Put one file in place. It must not exist yet, so nothing is ever written into an existing file. */
function place(root, mode, source, target, mtimeMs) {
  if (!isInside(join(root, 'clips'), target))
    throw new Stop(`Refused to write ${target}: it is not in the clips of the test folder.`)
  ownFolder(root, dirname(target))
  remove(root, target)
  if (mode === 'link') {
    // A link is the same file as the original, so its date and rights are left alone.
    linkSync(source, target)
    return
  }
  copyFileSync(source, target, constants.COPYFILE_EXCL)
  chmodSync(target, 0o666)
  // Clips without a date in their name are sorted by the date of the file.
  if (Math.abs(statSync(target).mtimeMs - mtimeMs) > 1)
    utimesSync(target, new Date(), mtimeMs / 1000)
}

function repairClips(root, manifest, folderNames, log) {
  const clipsDir = join(root, 'clips')
  ownFolder(root, clipsDir)
  const plan = repairPlan(manifest.files, listFiles(clipsDir))
  for (const target of plan.remove) remove(root, join(clipsDir, target))

  // Keep the folders that are imported or hold a clip, throw away other empty ones.
  const keep = new Set(folderNames.map(samePathKey))
  for (const file of manifest.files)
    for (let dir = dirname(file.target); dir !== '.'; dir = dirname(dir)) keep.add(samePathKey(dir))
  removeEmptyFolders(root, clipsDir, keep)
  for (const name of folderNames) ownFolder(root, join(clipsDir, name))

  const restore = []
  let missing = 0
  for (const file of plan.restore) {
    const info = statOrNull(file.source)
    if (!info?.isFile()) {
      missing++
      continue
    }
    // The original may have changed since the clips were picked.
    file.size = info.size
    file.mtimeMs = info.mtimeMs
    restore.push(file)
  }
  if (missing)
    log(`${missing} originals are gone, so those clips are missing here. Use --new to pick again.`)

  const bytes = manifest.mode === 'link' ? 0 : restore.reduce((sum, f) => sum + f.size, 0)
  const disk = statfsSync(root)
  const free = disk.bavail * disk.bsize
  if (bytes > 0 && bytes + SPARE_BYTES > free)
    throw new Stop(
      `Not enough room: ${size(bytes)} to copy and ${size(free)} free (1 GB is kept free). Try --count.`
    )

  if (restore.length)
    log(
      manifest.mode === 'link'
        ? `Linking ${count(restore.length, 'file')}...`
        : `Copying ${count(restore.length, 'file')} (${size(bytes)})...`
    )
  let done = 0
  for (const file of restore) {
    place(root, manifest.mode, file.source, join(clipsDir, file.target), file.mtimeMs)
    if (++done % (manifest.mode === 'link' ? 5000 : 50) === 0) log(`  ${done} of ${restore.length}`)
  }
  if (plan.remove.length)
    log(`Removed ${count(plan.remove.length, 'file')} that did not belong or had changed.`)
}

/** Thumbnails belong to a name and size, so those of the real app fit the copies. */
function copyThumbnails(root, realDataDir, keys) {
  const from = join(realDataDir, 'clip-cache', 'thumbs')
  const to = join(root, 'data', 'clip-cache', 'thumbs')
  ownFolder(root, to)
  const have = new Set(readdirSync(to))
  for (const key of keys) {
    const name = `${key}.jpg`
    if (have.has(name) || !existsSync(join(from, name))) continue
    copyFileSync(join(from, name), join(to, name), constants.COPYFILE_EXCL)
  }
}

/** The data as it is in the real app now, with every folder pointing into the test folder. */
function writeData(root, userData, names, index, keys) {
  const dataDir = join(root, 'data')
  ownFolder(root, dataDir)
  for (const old of ['userdata.json', 'userdata.json.bak', 'userdata.json.tmp', 'backups'])
    remove(root, join(dataDir, old))
  const folders = testFolders(userData.folders, names, join(root, 'clips'))
  writeJson(join(dataDir, 'userdata.json'), { ...userData, folders })

  // The test app makes an index of its own. The real one holds real paths and is never copied, only
  // what is known about the videos themselves, so they do not all have to be read again.
  const indexFile = join(dataDir, 'index.json')
  if (!existsSync(indexFile)) {
    const probes = {}
    for (const key of keys) if (index.probes?.[key]) probes[key] = index.probes[key]
    writeJson(indexFile, { v: 1, files: {}, probes })
  }
}

/** The imported folders of the test copy that are not inside it. */
function foldersOutside(root) {
  const data = readJson(join(root, 'data', 'userdata.json'))
  if (!data) throw new Stop('The data of the test copy cannot be read. Start without --keep.')
  return data.folders.filter((f) => !mayChangeFile(root, f.path))
}

/** Make the test folder ready. Gives the folder, or null for a dry run. */
export function prepare({ realDataDir, repoDir, testDir, options, log = console.log }) {
  const userData = readJson(join(realDataDir, 'userdata.json'))
  const index = readJson(join(realDataDir, 'index.json'))
  if (!Array.isArray(userData?.folders) || !index?.files)
    throw new Stop(`No library found in ${realDataDir}. Open Clip Shelf once first.`)

  const mode = options.all ? 'link' : 'copy'
  const root = resolve(testDir || defaultRoot(options.all, userData.folders))
  checkTestFolder(root, realDataDir, repoDir, userData.folders)
  if (options.all) {
    const drive = parse(root).root.toLowerCase()
    if (userData.folders.some((f) => parse(resolve(f.path)).root.toLowerCase() !== drive))
      throw new Stop(`--all needs the test folder on the same drive as the clips, not ${root}.`)
  }
  log(`Test folder: ${root}`)
  if (options.all)
    log(
      'Whole library as hard links: deleting or moving them is safe, but writing INTO a file also ' +
        'changes the original. Only use this for speed tests.'
    )

  const dataDir = join(root, 'data')
  if (!options.dryRun && mayChangeFile(root, dataDir) && testAppIsOpen(dataDir))
    throw new Stop('The test app is still open. Close it first.')

  const manifestFile = join(root, 'manifest.json')
  let manifest = options.fresh ? null : readJson(manifestFile)
  if (manifest && manifest.mode !== mode)
    throw new Stop(
      `This test copy was made ${mode === 'link' ? 'without' : 'with'} --all. Add --new.`
    )
  if (manifest && options.count) log('The clips were picked before, so --count needs --new.')

  if (options.dryRun) {
    const set =
      manifest ??
      makeManifest({ mode, count: options.count ?? DEFAULT_COUNT, userData, index, log })
    const bytes = set.files.reduce((sum, f) => sum + f.size, 0)
    log(
      `${manifest ? 'The test copy has' : 'Would pick'} ${set.keys.length} clips, ` +
        `${set.files.length} files, ${size(bytes)}${mode === 'link' ? ' (as links, no extra space)' : ''}.`
    )
    log('From:')
    for (const f of userData.folders) log(`  ${f.path}`)
    log('Nothing was written.')
    return null
  }

  try {
    mkdirSync(root, { recursive: true })
  } catch (err) {
    throw new Stop(`Cannot make ${root}: ${err.message}`)
  }
  writeFileSync(join(root, TEST_MARKER), MARKER_TEXT)

  if (options.keep) {
    if (manifest && existsSync(join(dataDir, 'userdata.json'))) {
      const outside = foldersOutside(root)
      for (const f of outside)
        log(`Outside the test folder, so nothing is deleted there: ${f.path}`)
      log('Starting the test copy as it was left.')
      return root
    }
    log('There is no test copy to keep yet, so one is made.')
  }

  if (options.fresh) {
    log('Throwing the old test copy away...')
    for (const name of ['clips', 'data', 'manifest.json']) remove(root, join(root, name))
  }
  if (!manifest) {
    // Without the list nothing is known about what is there.
    remove(root, join(root, 'clips'))
    manifest = makeManifest({ mode, count: options.count ?? DEFAULT_COUNT, userData, index, log })
    // Noted before copying, so a copy that is interrupted goes on with the same clips.
    writeJson(manifestFile, manifest)
  }

  manifest.folders = folderDirNames(userData.folders, manifest.folders)
  writeData(root, userData, manifest.folders, index, manifest.keys)
  repairClips(
    root,
    manifest,
    userData.folders.map((f) => manifest.folders[f.id]),
    log
  )
  writeJson(manifestFile, manifest)
  copyThumbnails(root, realDataDir, manifest.keys)

  // The last check before the app starts on it.
  const outside = foldersOutside(root)
  if (outside.length)
    throw new Stop(`Stopped: a folder still points outside the test folder: ${outside[0].path}`)
  log(`Ready: ${manifest.keys.length} clips.`)
  return root
}

function main() {
  if (process.platform !== 'win32') throw new Stop('npm run dev:test only works on Windows.')
  const repoDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const { productName } = readJson(join(repoDir, 'package.json'))
  const options = parseArgs(process.argv.slice(2))
  const root = prepare({
    realDataDir: join(process.env.APPDATA, productName),
    repoDir,
    testDir: process.env.CLIP_SHELF_TEST_DIR,
    options
  })
  if (!root) return

  const env = { ...process.env, CLIP_SHELF_TEST: '1', CLIP_SHELF_TEST_DIR: root }
  delete env.ELECTRON_RUN_AS_NODE
  const vite = join(repoDir, 'node_modules', 'electron-vite', 'bin', 'electron-vite.js')
  spawn(process.execPath, [vite, 'dev'], { cwd: repoDir, env, stdio: 'inherit' }).on(
    'exit',
    (code) => process.exit(code ?? 0)
  )
}

// Only when run from the command line, not when a test imports the functions.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main()
  } catch (err) {
    if (!(err instanceof Stop)) throw err
    console.error(err.message)
    process.exit(1)
  }
}
