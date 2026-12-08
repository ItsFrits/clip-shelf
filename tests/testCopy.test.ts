import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync
} from 'fs'
import { homedir } from 'os'
import { dirname, join, parse, relative } from 'path'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  folderDirNames,
  pickClips,
  planFiles,
  repairPlan,
  testFolderProblem
} from '../scripts/test-copy-plan.mjs'
import { defaultRoot, parseArgs, prepare } from '../scripts/test-copy.mjs'
import { makeClipKey } from '../src/main/lib/naming'
import {
  TEST_MARKER,
  isInside,
  mayChangeFile,
  realPath,
  testRootFromEnv
} from '../src/main/lib/testFolder'
import { tmpDir } from './helpers'

/** Every file under a folder with its size, date and content, to see that nothing was touched. */
function snapshot(dir: string): string[] {
  const out: string[] = []
  const walk = (d: string): void => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name)
      if (e.isDirectory()) walk(p)
      else {
        const s = statSync(p)
        out.push(`${relative(dir, p)}|${s.size}|${s.mtimeMs}|${readFileSync(p, 'utf8')}`)
      }
    }
  }
  walk(dir)
  return out.sort()
}

// ---------------------------------------------------------------- a made-up library

let base: string
let real: string
let dataDir: string
let repoDir: string
let testDir: string
let obs: string
let relive: string
let log: string[]

const OLD = new Date('2025-03-04T05:06:07Z')
const SHOT = 'Replay 2026-10-09 23-45-30.mp4'
const NODATE = 'nice goal.mp4'

interface Rec {
  path: string
  folderId: string
  key: string
  name: string
  date: number
  size: number
  mtimeMs: number
  audioPath?: string
  hints: string[]
}

function clip(path: string, folderId: string, content: string, audio?: string): Rec {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
  utimesSync(path, OLD, OLD)
  if (audio) writeFileSync(audio, 'mic of ' + content)
  const name = parse(path).base
  const s = statSync(path)
  return {
    path,
    folderId,
    key: makeClipKey(name, s.size),
    name,
    date: s.mtimeMs,
    size: s.size,
    mtimeMs: s.mtimeMs,
    audioPath: audio,
    hints: []
  }
}

let records: Rec[]

beforeEach(() => {
  base = realPath(tmpDir('testcopy-'))
  real = join(base, 'real')
  dataDir = join(real, 'appdata', 'Clip Shelf')
  obs = join(real, 'videos', 'OBS')
  relive = join(real, 'videos', 'ReLive')
  repoDir = join(base, 'repo')
  testDir = join(base, 'test copy')
  log = []
  mkdirSync(join(dataDir, 'clip-cache', 'thumbs'), { recursive: true })
  mkdirSync(repoDir, { recursive: true })
  records = [
    clip(join(obs, SHOT), 'obs', 'the shot'),
    clip(join(obs, 'Flicks', SHOT), 'obs', 'the shot'),
    clip(join(relive, NODATE), 'relive', 'a nice goal!', join(relive, 'nice goal.m4a'))
  ]
  writeFileSync(join(dataDir, 'clip-cache', 'thumbs', records[0].key + '.jpg'), 'thumb')
  writeData()
})

function writeData(extra: Record<string, unknown> = {}): void {
  writeFileSync(
    join(dataDir, 'userdata.json'),
    JSON.stringify({
      v: 1,
      folders: [
        { id: 'obs', path: obs, name: 'OBS' },
        { id: 'relive', path: relive, name: 'ReLive' }
      ],
      tags: [{ id: 't1', name: 'Goal' }],
      clips: { [records[2].key]: { tags: ['t1'], rating: 4 } },
      projects: [{ id: 'p1', clipKeys: [records[0].key] }],
      settings: {},
      ...extra
    })
  )
  const files = Object.fromEntries(records.map((r) => [r.path, r]))
  const probes = { [records[0].key]: { rev: 1, durationMs: 1234 } }
  writeFileSync(join(dataDir, 'index.json'), JSON.stringify({ v: 1, files, probes }))
}

function run(args: string[] = [], at = testDir): string | null {
  return prepare({
    realDataDir: dataDir,
    repoDir,
    testDir: at,
    options: parseArgs(args),
    log: (line: string) => log.push(line)
  })
}

const testData = (): { folders: { id: string; path: string }[]; tags: { name: string }[] } =>
  JSON.parse(readFileSync(join(testDir, 'data', 'userdata.json'), 'utf8'))

const inCopy = (...parts: string[]): string => join(testDir, 'clips', ...parts)

describe('making the test copy', () => {
  it('copied the clips with their subfolders, audio and dates, and left the real ones alone', () => {
    const before = snapshot(real)
    expect(run()).toBe(testDir)
    expect(readFileSync(inCopy('OBS', SHOT), 'utf8')).toBe('the shot')
    expect(readFileSync(inCopy('OBS', 'Flicks', SHOT), 'utf8')).toBe('the shot')
    expect(readFileSync(inCopy('ReLive', 'nice goal.m4a'), 'utf8')).toBe('mic of a nice goal!')
    expect(Math.abs(statSync(inCopy('ReLive', NODATE)).mtimeMs - OLD.getTime())).toBeLessThan(2)
    expect(existsSync(join(testDir, TEST_MARKER))).toBe(true)
    expect(existsSync(join(testDir, 'data', 'clip-cache', 'thumbs', records[0].key + '.jpg'))).toBe(
      true
    )
    expect(snapshot(real)).toEqual(before)
  })

  it('pointed every folder into the test folder and put no real path in its data', () => {
    run()
    expect(testData().folders.map((f) => f.path)).toEqual([inCopy('OBS'), inCopy('ReLive')])
    const index = readFileSync(join(testDir, 'data', 'index.json'), 'utf8')
    expect(index).not.toContain('videos')
    expect(JSON.parse(index)).toEqual({
      v: 1,
      files: {},
      probes: { [records[0].key]: { rev: 1, durationMs: 1234 } }
    })
    expect(readFileSync(join(testDir, 'data', 'userdata.json'), 'utf8')).not.toContain('videos')
  })

  it('put everything back on the next start', () => {
    run()
    const before = snapshot(real)
    rmSync(inCopy('OBS', SHOT))
    renameSync(inCopy('ReLive', NODATE), inCopy('OBS', 'moved.mp4'))
    appendFileSync(inCopy('OBS', 'Flicks', SHOT), ' and more')
    mkdirSync(inCopy('OBS', 'New folder'))
    writeFileSync(inCopy('OBS', 'New folder', 'added.mp4'), 'x')
    writeFileSync(
      join(testDir, 'data', 'userdata.json'),
      JSON.stringify({ ...testData(), tags: [] })
    )

    run()
    expect(readFileSync(inCopy('OBS', SHOT), 'utf8')).toBe('the shot')
    expect(readFileSync(inCopy('OBS', 'Flicks', SHOT), 'utf8')).toBe('the shot')
    expect(readFileSync(inCopy('ReLive', NODATE), 'utf8')).toBe('a nice goal!')
    expect(existsSync(inCopy('OBS', 'moved.mp4'))).toBe(false)
    expect(existsSync(inCopy('OBS', 'New folder'))).toBe(false)
    expect(testData().tags.map((t) => t.name)).toEqual(['Goal'])
    expect(snapshot(real)).toEqual(before)
  })

  it('left everything as it was with --keep', () => {
    run()
    rmSync(inCopy('OBS', SHOT))
    writeFileSync(
      join(testDir, 'data', 'userdata.json'),
      JSON.stringify({ ...testData(), tags: [] })
    )
    run(['--keep'])
    expect(existsSync(inCopy('OBS', SHOT))).toBe(false)
    expect(testData().tags).toEqual([])
  })

  it('told about a folder outside the test folder that was added by hand, with --keep', () => {
    run()
    const data = testData()
    data.folders.push({ id: 'hand', path: obs })
    writeFileSync(join(testDir, 'data', 'userdata.json'), JSON.stringify(data))
    run(['--keep'])
    expect(log.join('\n')).toContain(`nothing is deleted there: ${obs}`)
  })

  it('removed a link to a real folder without touching what is in it', () => {
    run()
    const before = snapshot(real)
    symlinkSync(obs, inCopy('OBS', 'link'), 'junction')
    run()
    expect(existsSync(inCopy('OBS', 'link'))).toBe(false)
    expect(snapshot(real)).toEqual(before)

    symlinkSync(obs, inCopy('link'), 'junction')
    symlinkSync(real, join(testDir, 'data', 'link'), 'junction')
    run(['--new'])
    expect(existsSync(inCopy('link'))).toBe(false)
    expect(snapshot(real)).toEqual(before)
  })

  it('did not write through a clips folder that was swapped for a link to a real folder', () => {
    run()
    const before = snapshot(real)
    rmSync(join(testDir, 'clips'), { recursive: true })
    symlinkSync(join(real, 'videos'), join(testDir, 'clips'), 'junction')
    run()
    expect(readFileSync(inCopy('OBS', SHOT), 'utf8')).toBe('the shot')
    expect(snapshot(real)).toEqual(before)
  })

  it('threw away clips it has no list of', () => {
    run()
    rmSync(join(testDir, 'manifest.json'))
    writeFileSync(inCopy('OBS', 'unknown.mp4'), 'x')
    run()
    expect(existsSync(inCopy('OBS', 'unknown.mp4'))).toBe(false)
    expect(existsSync(inCopy('OBS', SHOT))).toBe(true)
  })

  it('copied again what was cut off with its full size', () => {
    run()
    writeFileSync(inCopy('OBS', SHOT), '\0'.repeat('the shot'.length))
    run()
    expect(readFileSync(inCopy('OBS', SHOT), 'utf8')).toBe('the shot')
  })

  it('did not make folders through a link in the data of the test copy', () => {
    run()
    const before = snapshot(real)
    rmSync(join(testDir, 'data', 'clip-cache'), { recursive: true })
    symlinkSync(obs, join(testDir, 'data', 'clip-cache'), 'junction')
    expect(() => run()).toThrow(/outside the test folder/)
    expect(existsSync(join(obs, 'thumbs'))).toBe(false)
    expect(snapshot(real)).toEqual(before)
  })

  it('picked again only with --new', () => {
    run()
    records.push(clip(join(obs, 'later.mp4'), 'obs', 'recorded later'))
    writeData()
    run()
    expect(existsSync(inCopy('OBS', 'later.mp4'))).toBe(false)
    run(['--new'])
    expect(existsSync(inCopy('OBS', 'later.mp4'))).toBe(true)
  })

  it('skipped a folder that is not there, and still pointed it into the test folder', () => {
    rmSync(relive, { recursive: true })
    run()
    expect(testData().folders[1].path).toBe(inCopy('ReLive'))
    expect(existsSync(inCopy('ReLive'))).toBe(true)
    expect(existsSync(inCopy('ReLive', NODATE))).toBe(false)
    expect(log.join('\n')).toContain('Not available')
  })

  it('wrote nothing on a dry run', () => {
    expect(run(['--dry-run'])).toBe(null)
    expect(existsSync(testDir)).toBe(false)
    expect(log.join('\n')).toContain('Would pick 2 clips, 4 files')
  })

  it('made links with --all, which can be deleted without losing the original', () => {
    const before = snapshot(real)
    run(['--all'])
    expect(statSync(inCopy('OBS', SHOT)).ino).toBe(statSync(join(obs, SHOT)).ino)
    rmSync(inCopy('OBS', SHOT))
    run(['--all'])
    expect(existsSync(inCopy('OBS', SHOT))).toBe(true)
    expect(() => run()).toThrow(/--new/)
    run(['--new'])
    expect(statSync(inCopy('OBS', SHOT)).ino).not.toBe(statSync(join(obs, SHOT)).ino)
    expect(snapshot(real)).toEqual(before)
  })

  it('refused a test folder in or around something real, and changed nothing', () => {
    const own = join(base, 'my own')
    mkdirSync(own)
    writeFileSync(join(own, 'photo.jpg'), 'mine')
    const places: [string, RegExp][] = [
      [obs, /inside a clip folder|contains a clip folder/],
      [join(obs, 'test'), /inside a clip folder/],
      [join(real, 'videos'), /contains a clip folder/],
      [dataDir, /the real data folder/],
      [join(dataDir, 'test'), /inside the real data folder/],
      [join(real, 'appdata'), /contains the real data folder/],
      [join(repoDir, 'test'), /inside the repository/],
      [base, /contains the real data folder/],
      [parse(base).root, /whole drive/],
      [own, /not empty/],
      [join(own, 'photo.jpg'), /it is a file/]
    ]
    const before = snapshot(base)
    for (const [place, reason] of places) {
      expect(() => run([], place), place).toThrow(reason)
      expect(() => run(['--new'], place), place).toThrow(reason)
    }
    expect(snapshot(base)).toEqual(before)
  })

  it('refused a test folder that is a link into a clip folder', () => {
    const link = join(base, 'looks harmless')
    symlinkSync(obs, link, 'junction')
    const before = snapshot(real)
    expect(() => run([], link)).toThrow(/clip folder/)
    expect(snapshot(real)).toEqual(before)
  })
})

describe('the default place', () => {
  it('was in the user folder, and for --all on the drive of the clips', () => {
    expect(defaultRoot(false, [])).toBe(join(homedir(), 'Clip Shelf Test'))
    const here = parse(process.cwd()).root
    expect(defaultRoot(true, [{ path: join(here, 'a') }, { path: join(here, 'b') }])).toBe(
      join(here.toUpperCase(), 'Clip Shelf Test')
    )
    expect(() => defaultRoot(true, [])).toThrow(/one drive/)
  })

  it.runIf(process.platform === 'win32')('stopped --all with clips on two drives', () => {
    expect(() => defaultRoot(true, [{ path: 'C:\\a' }, { path: 'D:\\b' }])).toThrow(/one drive/)
  })
})

describe('the options', () => {
  it('read them and refused what they did not know', () => {
    expect(parseArgs(['--new', '--count', '20'])).toMatchObject({ fresh: true, count: 20 })
    expect(parseArgs(['--count=5', '--all'])).toMatchObject({ all: true, count: 5 })
    expect(() => parseArgs(['--kep'])).toThrow(/Unknown option/)
    expect(() => parseArgs(['--count=0'])).toThrow(/whole number/)
    expect(() => parseArgs(['--keep', '--new'])).toThrow(/not both/)
  })
})

describe('which clips are picked', () => {
  const rec = (
    key: string,
    date: number,
    folderId = 'a',
    audioPath?: string
  ): { key: string; date: number; folderId: string; audioPath?: string; path: string } => ({
    key,
    date,
    folderId,
    audioPath,
    path: key
  })
  const many = Array.from({ length: 40 }, (_, i) => rec('k' + i, 1000 + i))

  it('took every clip of a project, also above the count', () => {
    const projects = [{ clipKeys: ['k0', 'k1', 'gone'] }]
    const picked = pickClips(many, { projects }, 1)
    expect(picked.has('k0') && picked.has('k1')).toBe(true)
    expect(picked.has('gone')).toBe(false)
  })

  it('took something from every folder and some clips with audio', () => {
    const records = [
      ...many,
      rec('old', 1, 'b'),
      ...Array.from({ length: 12 }, (_, i) => rec('mic' + i, 10 + i, 'a', 'x.m4a'))
    ]
    const picked = pickClips(records, {}, 1)
    expect(picked.has('old')).toBe(true)
    expect([...picked].filter((k) => k.startsWith('mic'))).toHaveLength(10)
    expect(picked.has('mic11')).toBe(true)
  })

  it('filled the rest with marked and other clips in turn, newest first', () => {
    const clips = { k0: { tags: ['t'], rating: 0 }, k1: { tags: [], rating: 3 } }
    const picked = pickClips(many, { clips }, 9)
    // Five newest for the folder, then k1, k34, k0, k33.
    expect([...picked].slice(5)).toEqual(['k1', 'k34', 'k0', 'k33'])
  })

  it('stopped when there were no more clips', () => {
    expect(pickClips(many.slice(0, 3), {}, 300).size).toBe(3)
  })

  it('brought both copies of a clip that is in two folders', () => {
    const folders = [
      { id: 'a', path: join(base, 'a') },
      { id: 'b', path: join(base, 'b') }
    ]
    const records = [
      { key: 'k', folderId: 'a', path: join(base, 'a', 'x.mp4') },
      { key: 'k', folderId: 'b', path: join(base, 'b', 'sub', 'x.mp4') },
      // Not in its folder, so there is no place for it.
      { key: 'k', folderId: 'a', path: join(base, 'elsewhere', 'x.mp4') }
    ]
    const plan = planFiles(records, new Set(['k']), folders, { a: 'a', b: 'b' })
    expect(plan.map((f: { target: string }) => f.target)).toEqual([
      join('a', 'x.mp4'),
      join('b', 'sub', 'x.mp4')
    ])
  })
})

describe('the folders of the copy', () => {
  it('gave folders with the same name their own place, and kept those places', () => {
    const folders = [
      { id: '1', path: join('x', 'Clips'), name: 'one' },
      { id: '2', path: join('y', 'clips'), name: 'two' }
    ]
    const names = folderDirNames(folders)
    expect(names).toEqual({ '1': 'Clips', '2': 'clips (2)' })
    const added = [{ id: '0', path: join('z', 'Clips'), name: 'new' }, ...folders]
    expect(folderDirNames(added, names)).toEqual({ ...names, '0': 'Clips (3)' })
  })

  it('used the shown name for a whole drive', () => {
    const drive = parse(process.cwd()).root
    expect(folderDirNames([{ id: '1', path: drive, name: 'My: drive' }])).toEqual({
      '1': 'My drive'
    })
  })
})

describe('what to repair', () => {
  const wanted = [
    { target: 'a', size: 1, mtimeMs: 10_000 },
    { target: 'b', size: 2, mtimeMs: 20_000 }
  ]
  it('left good files, and replaced wrong ones, links and extras', () => {
    expect(repairPlan(wanted, [{ ...wanted[0], mtimeMs: 11_000, link: false }])).toEqual({
      remove: [],
      restore: [wanted[1]]
    })
    expect(
      repairPlan(wanted, [
        { ...wanted[0], size: 9, link: false },
        { ...wanted[1], link: true },
        { target: 'c', size: 1, mtimeMs: 1, link: false }
      ])
    ).toEqual({ remove: ['a', 'b', 'c'], restore: wanted })
  })

  it('replaced a file of the right size with another date', () => {
    expect(repairPlan([wanted[0]], [{ ...wanted[0], mtimeMs: 99_000, link: false }])).toEqual({
      remove: ['a'],
      restore: [wanted[0]]
    })
  })
})

describe('where the test folder may be', () => {
  const root = join(parse(process.cwd()).root, 'somewhere', 'test')
  const ok = { root, keepOut: [], isFile: false, entries: [], hasMarker: false }

  it('allowed a new or empty folder, and a full one that it made', () => {
    expect(testFolderProblem(ok)).toBe(null)
    expect(testFolderProblem({ ...ok, entries: ['data'], hasMarker: true })).toBe(null)
  })

  it('allowed a folder next to one with a longer name', () => {
    const keepOut = [{ label: 'x', path: root + ' videos' }]
    expect(testFolderProblem({ ...ok, keepOut })).toBe(null)
  })
})

describe('inside or not', () => {
  it('knew what is inside a folder', () => {
    const dir = join(base, 'dir')
    expect(isInside(dir, dir)).toBe(true)
    expect(isInside(dir, join(dir, '..hidden'))).toBe(true)
    expect(isInside(dir, join(dir, '..', 'other'))).toBe(false)
    expect(isInside(dir, dir + ' 2')).toBe(false)
    expect(isInside(dir, base)).toBe(false)
  })

  it.runIf(process.platform === 'win32')('did not mind capitals on Windows', () => {
    expect(isInside('C:\\Test', 'c:\\test\\a.mp4')).toBe(true)
    expect(isInside('C:\\Test', 'D:\\Test\\a.mp4')).toBe(false)
  })

  it('let the test copy delete only what is really inside its folder', () => {
    run()
    expect(mayChangeFile(null, join(obs, SHOT))).toBe(true)
    expect(mayChangeFile(testDir, inCopy('OBS', SHOT))).toBe(true)
    expect(mayChangeFile(testDir, join(obs, SHOT))).toBe(false)
    expect(mayChangeFile(testDir, testDir)).toBe(false)
    expect(mayChangeFile(testDir, join(testDir, 'clips', '..', '..', 'real'))).toBe(false)
    symlinkSync(obs, inCopy('link'), 'junction')
    expect(mayChangeFile(testDir, inCopy('link', SHOT))).toBe(false)
  })

  it('started as the test copy only when asked, not packaged and on a test folder', () => {
    run()
    const env = { CLIP_SHELF_TEST: '1', CLIP_SHELF_TEST_DIR: testDir }
    expect(testRootFromEnv(env, false)).toBe(testDir)
    expect(testRootFromEnv(env, true)).toBe(null)
    // The place alone is a setting for the script: npm run dev stays the normal app.
    expect(testRootFromEnv({ CLIP_SHELF_TEST_DIR: testDir }, false)).toBe(null)
    expect(() => testRootFromEnv({ CLIP_SHELF_TEST: '1' }, false)).toThrow()
    expect(() => testRootFromEnv({ ...env, CLIP_SHELF_TEST_DIR: obs }, false)).toThrow()
    rmSync(join(testDir, 'data'), { recursive: true })
    symlinkSync(dataDir, join(testDir, 'data'), 'junction')
    expect(() => testRootFromEnv(env, false)).toThrow(/outside/)
  })
})
