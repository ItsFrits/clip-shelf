import { describe, expect, it } from 'vitest'
import {
  LOGO_CLIPS,
  LOGO_SMALL_CLIPS,
  LOGO_THEMES,
  logoDetail,
  logoIconSvg,
  logoPalette,
  logoParts,
  type LogoClip
} from '../src/shared/logo'
import { clipGap } from '../src/shared/logoMotion'

/** The space between two clips as they stand; below zero they overlap. */
function gap(left: LogoClip, right: LogoClip): number {
  return clipGap(left, { lean: left.lean, dx: 0 }, right, { lean: right.lean, dx: 0 })
}

describe('logo colors', () => {
  it('never uses a color twice, whatever the theme color', () => {
    for (const theme of LOGO_THEMES) {
      const { strip, left, lean1, lean2 } = logoPalette(theme)
      expect(new Set([strip, left, lean1, lean2]).size).toBe(4)
    }
  })

  it('has the approved colors for orange', () => {
    expect(logoPalette('orange')).toEqual({
      strip: '#ff8f3f',
      left: '#4da3ff',
      lean1: '#4fd1a5',
      lean2: '#b184ff',
      shelf: '#eceef3',
      tile: '#151821',
      ink: '#1f1108'
    })
  })
})

describe('logo detail', () => {
  it('gets simpler as the icon gets smaller', () => {
    expect([16, 20, 24].map(logoDetail)).toEqual(['simple', 'simple', 'simple'])
    expect([32, 40].map(logoDetail)).toEqual(['plain', 'plain'])
    expect([48, 64, 256, 1024].map(logoDetail)).toEqual(['full', 'full', 'full', 'full'])
  })

  it('leaves out the film holes at 32 pixels and the supports below that', () => {
    const shapes = (detail: 'full' | 'plain' | 'simple', id: string): number =>
      logoParts('orange', detail).find((p) => p.id === id)!.shapes.length
    // The clip itself, the play symbol and twelve film holes.
    expect(shapes('full', 'strip')).toBe(14)
    expect(shapes('plain', 'strip')).toBe(2)
    expect(shapes('full', 'shelf')).toBe(3)
    expect(shapes('simple', 'shelf')).toBe(1)
    expect(logoParts('orange', 'simple').map((p) => p.id)).toEqual([
      'left',
      'strip',
      'lean1',
      'shelf'
    ])
  })

  it('draws a tile with the art on it', () => {
    const svg = logoIconSvg('orange', 64)
    expect(svg).toContain('width="64" height="64" viewBox="0 0 256 256"')
    expect(svg).toContain('<rect width="256" height="256" rx="54" fill="#151821"/>')
    expect(svg).not.toContain('NaN')
    expect(logoIconSvg('blue', 16)).not.toContain('NaN')
  })
})

describe('logo shapes', () => {
  for (const [name, clips] of [
    ['full', LOGO_CLIPS],
    ['small', LOGO_SMALL_CLIPS]
  ] as const) {
    it(`never overlaps clips in the ${name} drawing`, () => {
      for (let i = 1; i < clips.length; i++)
        expect(gap(clips[i - 1], clips[i])).toBeGreaterThan(-0.05)
    })

    it(`rests the leaning clips against their neighbour in the ${name} drawing`, () => {
      for (let i = 1; i < clips.length; i++)
        if (clips[i].lean) expect(gap(clips[i - 1], clips[i])).toBeLessThan(0.5)
    })
  }
})
