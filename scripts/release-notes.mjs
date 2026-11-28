// Usage: node scripts/release-notes.mjs 0.2.0
// Prints the notes of that version from CHANGELOG.md. The release build uses them as the text of
// the GitHub release.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The text under "## version", or null when there is none. A leading "v" is allowed. */
export function releaseNotes(changelog, version) {
  const heading = `## ${version.replace(/^v/, '')}`
  const lines = changelog.split(/\r?\n/)
  const start = lines.findIndex((line) => line.trimEnd() === heading)
  if (start < 0) return null
  const end = lines.findIndex((line, i) => i > start && /^##\s/.test(line))
  const notes = lines
    .slice(start + 1, end < 0 ? lines.length : end)
    .join('\n')
    .trim()
  return notes || null
}

// Only when run from the command line, not when a test imports the function.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const version = process.argv[2] ?? ''
  const notes = version ? releaseNotes(readFileSync('CHANGELOG.md', 'utf8'), version) : null
  if (!notes) {
    console.error(`CHANGELOG.md has no notes for version "${version}"`)
    process.exit(1)
  }
  console.log(notes)
}
