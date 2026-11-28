import { describe, expect, it } from 'vitest'
import { releaseNotes } from '../scripts/release-notes.mjs'

const SAMPLE = `# Changelog

## Unreleased

## 0.2.0

### Added
- A new thing

### Fixed
- An old thing

## 0.1.10
- Not part of 0.1.1

## 0.1.1
- The last one
`

describe('releaseNotes', () => {
  it('takes the text of one version, with its groups', () => {
    expect(releaseNotes(SAMPLE, '0.2.0')).toBe(
      '### Added\n- A new thing\n\n### Fixed\n- An old thing'
    )
  })

  it('accepts a tag name and Windows line endings', () => {
    expect(releaseNotes(SAMPLE.replace(/\n/g, '\r\n'), 'v0.1.10')).toBe('- Not part of 0.1.1')
  })

  it('does not mix up versions that start the same, and reads the last one', () => {
    expect(releaseNotes(SAMPLE, '0.1.1')).toBe('- The last one')
  })

  it('gives nothing for a missing or empty version', () => {
    expect(releaseNotes(SAMPLE, '0.3.0')).toBeNull()
    expect(releaseNotes(SAMPLE, 'Unreleased')).toBeNull()
  })
})
