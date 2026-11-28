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

type Point = [number, number]

/** The corner centres of a clip: a rounded rectangle is everything within `radius` of this shape. */
function core(clip: LogoClip): Point[] {
  const { x, width, height, radius, floor, lean } = clip
  const px = x + radius
  const py = floor - radius
  const angle = (lean * Math.PI) / 180
  const corners: Point[] = [
    [x + radius, floor - height + radius],
    [x + width - radius, floor - height + radius],
    [x + width - radius, floor - radius],
    [x + radius, floor - radius]
  ]
  return corners.map(([cx, cy]) => [
    px + (cx - px) * Math.cos(angle) + (cy - py) * Math.sin(angle),
    py - (cx - px) * Math.sin(angle) + (cy - py) * Math.cos(angle)
  ])
}

function pointToSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const t = Math.max(
    0,
    Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))
  )
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}

/** The space between two clips next to each other; below zero they overlap. */
function gap(left: LogoClip, right: LogoClip): number {
  const [a, b] = [core(left), core(right)]
  const distances = [
    [a, b],
    [b, a]
  ].flatMap(([points, other]) =>
    points.flatMap((p) => other.map((from, i) => pointToSegment(p, from, other[(i + 1) % 4])))
  )
  return Math.min(...distances) - left.radius - right.radius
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
