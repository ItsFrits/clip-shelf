// The test copy of the app (npm run dev:test): a folder with a copy of the data and some clips, in
// which anything may be deleted. The script that makes the copy loads this file too, so it only
// uses what comes with Node.
import { existsSync, realpathSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

/** A folder only counts as a test folder when this file is in it. */
export const TEST_MARKER = 'clip-shelf-test-folder.txt'

/** The real location of a path, with links followed, also when the end of it does not exist yet. */
export function realPath(path: string): string {
  let current = resolve(path)
  const missing: string[] = []
  for (;;) {
    try {
      return join(realpathSync.native(current), ...missing)
    } catch {
      const parent = dirname(current)
      if (parent === current) return join(current, ...missing)
      missing.unshift(basename(current))
      current = parent
    }
  }
}

/** Whether path is the folder itself or something in it. Links are not followed, see realPath. */
export function isInside(folder: string, path: string): boolean {
  const rel = relative(resolve(folder), resolve(path))
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel))
}

/**
 * Whether the app may delete or change this file. The normal app may; the test copy only touches
 * what is really inside its own folder. Everything that changes files on disk has to ask this.
 */
export function mayChangeFile(testRoot: string | null, path: string): boolean {
  if (!testRoot) return true
  const root = realPath(testRoot)
  const real = realPath(path)
  return relative(root, real) !== '' && isInside(root, real)
}

/**
 * The test folder the app was started on, or null for the normal app. Throws when a test copy was
 * asked for and the folder is not one, so the app never goes on with the real data by accident.
 */
export function testRootFromEnv(
  env: Record<string, string | undefined>,
  packaged: boolean
): string | null {
  if (packaged || env.CLIP_SHELF_TEST !== '1') return null
  const root = env.CLIP_SHELF_TEST_DIR
  if (!root || !isAbsolute(root) || !existsSync(join(root, TEST_MARKER)))
    throw new Error(`Not a test folder: ${root ?? '(none)'}. Start with npm run dev:test.`)
  if (!mayChangeFile(root, join(root, 'data')))
    throw new Error(`The data folder of the test copy points outside it: ${root}`)
  return root
}
