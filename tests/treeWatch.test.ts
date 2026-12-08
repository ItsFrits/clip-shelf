import { mkdirSync, renameSync, rmSync, writeFileSync } from 'fs'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { type TreeWatch, watchTree } from '../src/main/lib/treeWatch'
import { sleep, tmpDir, waitFor } from './helpers'

let root: string
let clips: string
let watcher: TreeWatch | undefined
let seen: string[]

beforeEach(() => {
  root = tmpDir()
  clips = join(root, 'clips')
  mkdirSync(clips)
  seen = []
})

afterEach(async () => {
  watcher?.close()
  watcher = undefined
  await sleep(100)
  try {
    rmSync(root, { recursive: true, force: true })
  } catch {
    /* Windows can keep a watched folder locked for a moment */
  }
})

async function watch(): Promise<void> {
  watcher = watchTree(
    clips,
    (name) => name === 'thumb_cache',
    (_event, filename) => seen.push(filename ?? ''),
    (err) => {
      throw err
    }
  )
  await watcher.ready
}

const saw = (...parts: string[]): Promise<void> =>
  waitFor(() => seen.includes(join(...parts)), 5000, parts.join('/'))

const watches = (): number =>
  process.getActiveResourcesInfo().filter((r) => r === 'FSEventWrap').length

describe('watchTree', () => {
  it('watches folders, not files, and leaves out ignored folders', async () => {
    mkdirSync(join(clips, 'one', 'deeper'), { recursive: true })
    mkdirSync(join(clips, 'thumb_cache'))
    for (let i = 0; i < 25; i++) writeFileSync(join(clips, 'one', `${i}.mp4`), 'x')
    const before = watches()
    await watch()
    // The folder itself, one and deeper.
    expect(watches() - before).toBe(3)
  })

  it('reports files in the folder and below it', async () => {
    mkdirSync(join(clips, 'one', 'deeper'), { recursive: true })
    await watch()
    writeFileSync(join(clips, 'top.mp4'), 'x')
    writeFileSync(join(clips, 'one', 'deeper', 'low.mp4'), 'x')
    await saw('top.mp4')
    await saw('one', 'deeper', 'low.mp4')
  })

  it('watches a folder that is made later', async () => {
    await watch()
    mkdirSync(join(clips, 'later'))
    await saw('later')
    writeFileSync(join(clips, 'later', 'a.mp4'), 'x')
    await saw('later', 'a.mp4')
  })

  it('says nothing after closing', async () => {
    await watch()
    watcher!.close()
    writeFileSync(join(clips, 'a.mp4'), 'x')
    await sleep(400)
    expect(seen).toEqual([])
  })

  it('throws when the folder is not there', () => {
    expect(() =>
      watchTree(
        join(root, 'nothing'),
        () => false,
        () => undefined,
        () => undefined
      )
    ).toThrow()
  })

  // Windows does not let you rename a folder while something below it is watched like this. It is
  // not used there, Windows has one watch for the whole tree.
  it.skipIf(process.platform === 'win32')('follows a folder that is renamed', async () => {
    mkdirSync(join(clips, 'old', 'deeper'), { recursive: true })
    await watch()
    renameSync(join(clips, 'old'), join(clips, 'new'))
    await saw('new')
    writeFileSync(join(clips, 'new', 'deeper', 'a.mp4'), 'x')
    await saw('new', 'deeper', 'a.mp4')
    expect(seen.some((p) => p.startsWith(join('old', 'deeper')))).toBe(false)
  })

  it.skipIf(process.platform === 'win32')('forgets a folder that is moved away', async () => {
    mkdirSync(join(clips, 'sub'))
    const before = watches()
    await watch()
    renameSync(join(clips, 'sub'), join(root, 'away'))
    await saw('sub')
    seen = []
    writeFileSync(join(root, 'away', 'a.mp4'), 'x')
    await sleep(400)
    expect(seen).toEqual([])
    expect(watches() - before).toBe(1)
  })
})
