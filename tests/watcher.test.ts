import { appendFileSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'fs'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Library } from '../src/main/library'
import { type FolderWatcher, watchFolder } from '../src/main/lib/watcher'
import { MediaTools } from '../src/main/media'
import { UserDataStore } from '../src/main/userData'
import { sleep, tmpDir, waitFor } from './helpers'

// These tests only care about which files are there, so no real videos are needed.
const tools = new MediaTools('no-ffmpeg', 'no-ffprobe')
tools.probe = async () => ({ failed: true })
tools.thumbnail = async () => false

let root: string
let clips: string
let watcher: FolderWatcher | undefined
let lib: Library | undefined

beforeEach(() => {
  root = tmpDir()
  clips = join(root, 'clips')
  mkdirSync(clips)
})

afterEach(async () => {
  watcher?.close()
  lib?.dispose()
  watcher = lib = undefined
  await sleep(100)
  try {
    rmSync(root, { recursive: true, force: true })
  } catch {
    /* Windows can keep a watched folder locked for a moment */
  }
})

function watch(includeSubfolders = true): [path: string, exists: boolean][] {
  const seen: [string, boolean][] = []
  watcher = watchFolder(clips, {
    includeSubfolders,
    settleMs: 300,
    ignore: (name) => name === 'thumb_cache' || name.endsWith('.tmp'),
    onChange: (path, exists) => seen.push([path, exists]),
    onLost: () => undefined,
    onError: (err) => {
      throw err
    }
  })
  return seen
}

describe('watchFolder', () => {
  it('reports a new file once, after it is done being written', async () => {
    const seen = watch()
    const file = join(clips, 'a.mp4')
    for (let i = 0; i < 6; i++) {
      appendFileSync(file, 'more')
      await sleep(100)
    }
    expect(seen).toEqual([])
    await waitFor(() => seen.length > 0, 5000, 'the new file')
    await sleep(600)
    expect(seen).toEqual([[file, true]])
  })

  it('reports a removed file', async () => {
    const file = join(clips, 'a.mp4')
    writeFileSync(file, 'x')
    const seen = watch()
    rmSync(file)
    await waitFor(() => seen.some(([p, exists]) => p === file && !exists), 5000, 'the removal')
  })

  it('finds the files of a subfolder that is moved in', async () => {
    const outside = join(root, 'outside')
    mkdirSync(join(outside, 'deeper'), { recursive: true })
    writeFileSync(join(outside, 'deeper', 'a.mp4'), 'x')
    const seen = watch()
    renameSync(outside, join(clips, 'moved'))
    const file = join(clips, 'moved', 'deeper', 'a.mp4')
    await waitFor(() => seen.some(([p, exists]) => p === file && exists), 5000, 'the moved file')
  })

  it('reports a subfolder that is moved away', async () => {
    const sub = join(clips, 'sub')
    mkdirSync(sub)
    writeFileSync(join(sub, 'a.mp4'), 'x')
    const seen = watch()
    renameSync(sub, join(root, 'away'))
    await waitFor(() => seen.some(([p, exists]) => p === sub && !exists), 5000, 'the folder')
  })

  it('says nothing about ignored names and other files', async () => {
    mkdirSync(join(clips, 'thumb_cache'))
    const seen = watch()
    writeFileSync(join(clips, 'thumb_cache', 'a.mp4'), 'x')
    writeFileSync(join(clips, 'half.tmp'), 'x')
    writeFileSync(join(clips, 'notes.txt'), 'x')
    writeFileSync(join(clips, 'real.mp4'), 'x')
    await waitFor(() => seen.length > 0, 5000, 'the real file')
    await sleep(600)
    expect(seen).toEqual([[join(clips, 'real.mp4'), true]])
  })

  it('stays out of subfolders when they are not included', async () => {
    mkdirSync(join(clips, 'sub'))
    const seen = watch(false)
    writeFileSync(join(clips, 'sub', 'nested.mp4'), 'x')
    writeFileSync(join(clips, 'top.mp4'), 'x')
    await waitFor(() => seen.some(([p]) => p === join(clips, 'top.mp4')), 5000, 'the top file')
    await sleep(600)
    expect(seen.some(([p]) => p.endsWith('nested.mp4'))).toBe(false)
  })
})

describe('Library watching', () => {
  const names = (): string[] =>
    lib!
      .allClips()
      .map((c) => c.name)
      .sort()

  async function start(): Promise<void> {
    const user = new UserDataStore(join(root, 'data', 'userdata.json'))
    user.addFolder({
      path: clips,
      name: 'Clips',
      includeSubfolders: true,
      pairAudio: true,
      suggestTags: false
    })
    lib = new Library({
      user,
      indexFile: join(root, 'data', 'index.json'),
      thumbDir: join(root, 'data', 'thumbs'),
      audioDir: join(root, 'data', 'audio'),
      tools,
      emit: () => undefined,
      pollMs: 200,
      settleMs: 300
    })
    await lib.start()
    await lib.idle()
  }

  // Elsewhere the system has no single watch for a whole tree.
  it.runIf(process.platform === 'win32' || process.platform === 'darwin')(
    'uses one system watch for a folder, however many files it has',
    async () => {
      for (const dir of ['one', 'two']) {
        mkdirSync(join(clips, dir))
        for (let i = 0; i < 25; i++) writeFileSync(join(clips, dir, `${i}.mp4`), 'x')
      }
      const watches = (): number =>
        process.getActiveResourcesInfo().filter((r) => r === 'FSEventWrap').length
      const before = watches()
      await start()
      await sleep(1000)
      expect(watches() - before).toBe(1)
    }
  )

  // Writing without a pause gives the system more changes than it can hold, so some are dropped.
  it('finds every file of a big pile that arrives at once', async () => {
    await start()
    for (let i = 0; i < 1500; i++)
      writeFileSync(join(clips, `a clip with a long name ${i}.mp4`), 'x'.repeat(i + 1))
    await waitFor(() => lib!.allClips().length === 1500, 15000, 'the whole pile')
  }, 30000)

  it('follows a subfolder that is moved in, renamed and removed', async () => {
    mkdirSync(join(root, 'outside'))
    writeFileSync(join(root, 'outside', 'first.mp4'), 'a')
    writeFileSync(join(root, 'outside', 'second.mp4'), 'bb')
    await start()

    renameSync(join(root, 'outside'), join(clips, 'moved'))
    await waitFor(() => lib!.allClips().length === 2, 5000, 'moved in')

    renameSync(join(clips, 'moved'), join(clips, 'renamed'))
    await waitFor(
      () =>
        lib!.allClips().length === 2 &&
        lib!.allClips().every((c) => c.files.length === 1 && c.files[0].path.includes('renamed')),
      5000,
      'renamed'
    )
    expect(names()).toEqual(['first', 'second'])

    rmSync(join(clips, 'renamed'), { recursive: true })
    await waitFor(() => lib!.allClips().length === 0, 5000, 'removed')
  })
})
