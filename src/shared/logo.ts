// The logo: clips on a wall shelf. This is the one source for its shapes and colors, used by the
// app itself and by scripts/export-icons.mjs, which makes the icon files from it.

import { mixHex } from './uiPrefs'

const HUES = {
  orange: '#ff8f3f',
  blue: '#4da3ff',
  green: '#4fd1a5',
  purple: '#b184ff',
  red: '#ff6470',
  yellow: '#ffd166'
}
type Hue = keyof typeof HUES

export type LogoTheme = 'orange' | 'blue' | 'green' | 'purple' | 'red'
export const LOGO_THEMES: LogoTheme[] = ['orange', 'blue', 'green', 'purple', 'red']

const TILE = '#151821'
/** The test copy of the app (npm run dev:test) has this tile, to tell its taskbar button apart. */
export const TEST_TILE = '#d92d3a'
const SHELF = '#eceef3'

/** The plain clips (left, first leaning, second leaning) per theme color, so no color shows twice. */
const SIDE_CLIPS: Record<LogoTheme, [Hue, Hue, Hue]> = {
  orange: ['blue', 'green', 'purple'],
  blue: ['orange', 'green', 'purple'],
  green: ['blue', 'orange', 'purple'],
  purple: ['blue', 'green', 'orange'],
  red: ['blue', 'green', 'purple']
}

export interface LogoPalette {
  /** The filmstrip has the theme color. */
  strip: string
  left: string
  lean1: string
  lean2: string
  shelf: string
  tile: string
  /** The play symbol and the film holes. */
  ink: string
}

export function logoPalette(theme: LogoTheme): LogoPalette {
  const [left, lean1, lean2] = SIDE_CLIPS[theme]
  return {
    strip: HUES[theme],
    left: HUES[left],
    lean1: HUES[lean1],
    lean2: HUES[lean2],
    shelf: SHELF,
    tile: TILE,
    ink: mixHex(HUES[theme], '#000000', 0.88)
  }
}

/** Small icons need a simpler drawing: film holes and supports turn to mush there. */
export type LogoDetail = 'full' | 'plain' | 'simple'

export function logoDetail(pixels: number): LogoDetail {
  if (pixels <= 24) return 'simple'
  return pixels < 48 ? 'plain' : 'full'
}

export type LogoShape =
  | {
      type: 'rect'
      x: number
      y: number
      width: number
      height: number
      radius: number
      fill: string
    }
  /** Filled and outlined in the same color, with round corners. */
  | { type: 'path'; d: string; fill: string; stroke: number }

export type LogoPartId = 'left' | 'strip' | 'lean1' | 'lean2' | 'shelf'

export interface LogoPart {
  id: LogoPartId
  transform?: string
  shapes: LogoShape[]
}

/** A clip standing on the floor, or leaning to the left by `lean` degrees. */
export interface LogoClip {
  id: Exclude<LogoPartId, 'shelf'>
  x: number
  width: number
  height: number
  radius: number
  lean: number
  floor: number
}

const round = (n: number): number => Math.round(n * 100) / 100

/** Where a leaning clip has to start to rest exactly against a surface at x = wall. */
function leaningX(wall: number, height: number, radius: number, lean: number): number {
  return round(wall + (height - 2 * radius) * Math.sin((lean * Math.PI) / 180))
}

const FLOOR = 186
const SMALL_FLOOR = 208

const standing = { lean: 0, floor: FLOOR }
const leaning = { width: 28, height: 130, radius: 8, lean: 14, floor: FLOOR }

export const LOGO_CLIPS: LogoClip[] = [
  { id: 'left', x: 29, width: 31, height: 128, radius: 9, ...standing },
  { id: 'strip', x: 67, width: 74, height: 160, radius: 13, ...standing },
  // The first rests against the filmstrip (which ends at 141), the second against the first.
  { id: 'lean1', x: leaningX(141, 130, 8, 14), ...leaning },
  { id: 'lean2', x: leaningX(170, 130, 8, 14), ...leaning }
]

/** The three clips of the drawing for 16 to 24 pixels. */
export const LOGO_SMALL_CLIPS: LogoClip[] = [
  { id: 'left', x: 16, width: 32, height: 144, radius: 8, lean: 0, floor: SMALL_FLOOR },
  { id: 'strip', x: 64, width: 96, height: 176, radius: 12, lean: 0, floor: SMALL_FLOOR },
  {
    id: 'lean1',
    x: leaningX(160, 144, 8, 14),
    width: 32,
    height: 144,
    radius: 8,
    lean: 14,
    floor: SMALL_FLOOR
  }
]

function rect(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  fill: string
): LogoShape {
  return { type: 'rect', x: round(x), y: round(y), width, height, radius, fill }
}

function playSymbol(cx: number, cy: number, size: number, fill: string): LogoShape {
  const left = round(cx - size * 0.36)
  const d = `M${left} ${cy - size / 2}L${round(cx + size * 0.5)} ${cy}L${left} ${cy + size / 2}Z`
  return { type: 'path', d, fill, stroke: round(size * 0.2) }
}

/** Two columns of six film holes along the sides of the filmstrip. */
function filmHoles(clip: LogoClip, fill: string): LogoShape[] {
  const [width, height, count] = [9, 13, 6]
  const top = clip.floor - clip.height
  const gap = (clip.height - 20 - count * height) / (count - 1)
  return [clip.x + 6, clip.x + clip.width - 15].flatMap((x) =>
    Array.from({ length: count }, (_, i) =>
      rect(x, top + 10 + i * (height + gap), width, height, 2.5, fill)
    )
  )
}

function clipPart(clip: LogoClip, fill: string, decoration: LogoShape[] = []): LogoPart {
  const top = clip.floor - clip.height
  return {
    id: clip.id,
    ...(clip.lean
      ? {
          transform: `rotate(${-clip.lean} ${round(clip.x + clip.radius)} ${clip.floor - clip.radius})`
        }
      : {}),
    shapes: [rect(clip.x, top, clip.width, clip.height, clip.radius, fill), ...decoration]
  }
}

const SUPPORTS = ['M54 214L78 214L54 236Z', 'M202 214L178 214L202 236Z']

/** The clips and the shelf, on a canvas of 256 by 256, without the tile behind them. */
export function logoParts(theme: LogoTheme, detail: LogoDetail): LogoPart[] {
  const colors = logoPalette(theme)

  if (detail === 'simple') {
    const [left, strip, lean1] = LOGO_SMALL_CLIPS
    return [
      clipPart(left, colors.left),
      clipPart(strip, colors.strip, [
        { type: 'path', d: 'M96 88L130 120L96 152Z', fill: colors.ink, stroke: 14 }
      ]),
      clipPart(lean1, colors.lean1),
      { id: 'shelf', shapes: [rect(0, 224, 256, 32, 12, colors.shelf)] }
    ]
  }

  const [left, strip, lean1, lean2] = LOGO_CLIPS
  const play = playSymbol(
    strip.x + strip.width / 2 + 2,
    strip.floor - strip.height / 2,
    36,
    colors.ink
  )
  return [
    clipPart(left, colors.left),
    clipPart(strip, colors.strip, [
      ...(detail === 'full' ? filmHoles(strip, colors.ink) : []),
      play
    ]),
    clipPart(lean1, colors.lean1),
    clipPart(lean2, colors.lean2),
    {
      id: 'shelf',
      shapes: [
        rect(22, 190, 212, 20, 10, colors.shelf),
        ...SUPPORTS.map((d): LogoShape => ({ type: 'path', d, fill: colors.shelf, stroke: 8 }))
      ]
    }
  ]
}

/** Inside the app the logo has no tile, so it is cropped to the art. */
export const LOGO_VIEWBOX = '18 19 220 220'
/** Moves the full drawing so the whole group sits in the middle of the canvas. */
export const LOGO_LIFT = 'translate(0 -3)'

function shapeSvg(shape: LogoShape): string {
  if (shape.type === 'rect') {
    const { x, y, width, height, radius, fill } = shape
    return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}"/>`
  }
  const { d, fill, stroke } = shape
  return `<path d="${d}" fill="${fill}" stroke="${fill}" stroke-width="${stroke}" stroke-linejoin="round"/>`
}

/** The icon at a size in pixels, on its dark tile. The size decides how detailed it is. */
export function logoIconSvg(theme: LogoTheme, pixels: number, tile = TILE): string {
  const detail = logoDetail(pixels)
  const scale = detail === 'simple' ? 0.875 : 0.86
  const lift = detail === 'simple' ? '' : ` ${LOGO_LIFT}`
  const art = logoParts(theme, detail)
    .map((part) => {
      const transform = part.transform ? ` transform="${part.transform}"` : ''
      return `<g${transform}>${part.shapes.map(shapeSvg).join('')}</g>`
    })
    .join('')
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${pixels}" height="${pixels}" viewBox="0 0 256 256">` +
    `<rect width="256" height="256" rx="54" fill="${tile}"/>` +
    `<g transform="translate(128 128) scale(${scale}) translate(-128 -128)${lift}">${art}</g></svg>`
  )
}
