import { describe, expect, it } from 'vitest'
import { ACTIONS } from '../src/shared/keymap'
import { platformText } from '../src/shared/platform'

describe('platformText', () => {
  it('keeps the Windows words on Windows, and before the platform is known', () => {
    expect(platformText('Move to recycle bin', 'win32')).toBe('Move to recycle bin')
    expect(platformText('Move to recycle bin', '')).toBe('Move to recycle bin')
  })

  it('says trash on Linux and macOS', () => {
    for (const platform of ['linux', 'darwin']) {
      expect(platformText('Move 3 clips to recycle bin?', platform)).toBe('Move 3 clips to trash?')
      expect(platformText('before reinstalling Windows.', platform)).toBe(
        'before reinstalling your system.'
      )
    }
  })

  it('leaves no recycle bin in the hotkey names on Linux', () => {
    for (const a of ACTIONS) expect(platformText(a.label, 'linux')).not.toMatch(/recycle/i)
  })
})
