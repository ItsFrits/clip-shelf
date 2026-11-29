// The sums behind the logo animations: where clips are while they move, and where they come to
// rest against each other when they tip over.

import { LOGO_CLIPS, type LogoClip } from './logo'
import type { JobProgress } from './types'

export interface ClipPose {
  /** Degrees to the left. */
  lean: number
  dx: number
  dy: number
  opacity: number
  /** Height factor for squash and stretch; the width does the opposite. */
  stretch: number
}

/** How a clip stands when nothing happens. */
export function restPose(index: number): ClipPose {
  return { lean: LOGO_CLIPS[index].lean, dx: 0, dy: 0, opacity: 1, stretch: 1 }
}

type Point = [number, number]

/** The corner centres of a clip: a rounded rectangle is everything within `radius` of this shape. */
export function clipCorners(clip: LogoClip, lean: number, dx = 0): Point[] {
  const { x, width, height, radius, floor } = clip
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
    dx + px + (cx - px) * Math.cos(angle) + (cy - py) * Math.sin(angle),
    py - (cx - px) * Math.sin(angle) + (cy - py) * Math.cos(angle)
  ])
}

function pointToSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const along = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)
  const t = Math.max(0, Math.min(1, along))
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}

function isInside(p: Point, shape: Point[]): boolean {
  const sides = shape.map((a, i) => {
    const b = shape[(i + 1) % shape.length]
    return Math.sign((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]))
  })
  return sides.every((s) => s > 0) || sides.every((s) => s < 0)
}

interface Placed {
  lean: number
  dx: number
}

/** The space between two clips; below zero they overlap. */
export function clipGap(a: LogoClip, aAt: Placed, b: LogoClip, bAt: Placed): number {
  const first = clipCorners(a, aAt.lean, aAt.dx)
  const second = clipCorners(b, bAt.lean, bAt.dx)
  let best = Infinity
  for (const [points, other] of [
    [first, second],
    [second, first]
  ]) {
    for (const p of points) {
      if (isInside(p, other)) return -a.radius - b.radius
      other.forEach((from, i) => {
        best = Math.min(best, pointToSegment(p, from, other[(i + 1) % other.length]))
      })
    }
  }
  return best - a.radius - b.radius
}

/** Clips may sink this far into each other, so they visibly touch. */
const TOUCH = -0.4
const STEP = 0.5

/** The filmstrip only tips: its foot stays where it is. */
function tipAgainst(index: number, left: Placed): Placed {
  const [neighbour, clip] = [LOGO_CLIPS[index - 1], LOGO_CLIPS[index]]
  let lean = 0
  while (lean < 80 && clipGap(neighbour, left, clip, { lean: lean + STEP, dx: 0 }) >= TOUCH)
    lean += STEP
  return { lean, dx: 0 }
}

/** A thin clip keeps about the angle of the one before it and slides its foot until they touch. */
function slideAgainst(index: number, left: Placed): Placed {
  const [neighbour, clip] = [LOGO_CLIPS[index - 1], LOGO_CLIPS[index]]
  const lean = Math.max(clip.lean, left.lean - 3)
  let dx = 60
  while (dx > -60 && clipGap(neighbour, left, clip, { lean, dx: dx - STEP }) >= TOUCH) dx -= STEP
  return { lean, dx }
}

/**
 * Where the clips end up when clip `from` leans `firstLean` degrees and the ones right of it
 * follow. Clips left of `from` stay as they stand.
 */
export function tippedPoses(from: number, firstLean: number): Placed[] {
  const poses: Placed[] = LOGO_CLIPS.map((clip) => ({ lean: clip.lean, dx: 0 }))
  poses[from] = { lean: firstLean, dx: 0 }
  for (let i = from + 1; i < LOGO_CLIPS.length; i++) {
    const tips = i === 1 || (i === 2 && from < 1)
    poses[i] = (tips ? tipAgainst : slideAgainst)(i, poses[i - 1])
  }
  return poses
}

const DOZE_LEAN = 27

/** The two leaning clips, slid down while still resting against the filmstrip and each other. */
export function dozePoses(): { index: number; lean: number; dx: number }[] {
  const radians = (degrees: number): number => (degrees * Math.PI) / 180
  const [, , first] = LOGO_CLIPS
  const slide =
    (first.height - 2 * first.radius) *
    (Math.sin(radians(DOZE_LEAN)) - Math.sin(radians(first.lean)))
  // A clip that leans further takes more room sideways, which the second one has to make.
  const wider =
    first.width / Math.cos(radians(DOZE_LEAN)) - first.width / Math.cos(radians(first.lean))
  return [
    { index: 2, lean: DOZE_LEAN, dx: slide },
    { index: 3, lean: DOZE_LEAN, dx: slide + wider }
  ]
}

/** The SVG transform of a clip in a pose. */
export function clipTransform(clip: LogoClip, pose: ClipPose): string {
  const px = clip.x + clip.radius
  const py = clip.floor - clip.radius
  // Squash and stretch happen around the middle of the clip, so it never moves sideways.
  const middle = clipCorners(clip, pose.lean).reduce((sum, [x]) => sum + x / 4, 0)
  return (
    `translate(${pose.dx} ${pose.dy}) ` +
    `translate(${middle} ${clip.floor}) scale(${2 - pose.stretch} ${pose.stretch}) ` +
    `translate(${-middle} ${-clip.floor}) rotate(${-pose.lean} ${px} ${py})`
  )
}

export type Easing = (t: number) => number

export const EASE: Record<'out' | 'fall' | 'back' | 'bounce', Easing> = {
  out: (t) => 1 - Math.pow(1 - t, 3),
  fall: (t) => t * t,
  /** Shoots a little past the end and comes back. */
  back: (t) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2),
  bounce: (t) => {
    const n = 7.5625
    const d = 2.75
    if (t < 1 / d) return n * t * t
    if (t < 2 / d) return n * (t - 1.5 / d) ** 2 + 0.75
    if (t < 2.5 / d) return n * (t - 2.25 / d) ** 2 + 0.9375
    return n * (t - 2.625 / d) ** 2 + 0.984375
  }
}

/**
 * A drop with a bounce, written out as keyframes. The browser can play those by itself, so they
 * stay smooth while the app is busy, unlike a movement that is calculated frame by frame.
 * `fade` is the part of the time in which the clip appears.
 */
export function dropKeyframes(
  distance: number,
  fade: number,
  steps = 30
): { offset: number; transform: string; opacity: number }[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    return {
      offset: t,
      transform: `translateY(${(EASE.bounce(t) - 1) * distance}px)`,
      opacity: Math.min(1, t / fade)
    }
  })
}

/** From this many clips in the queue the logo shows that it is busy. */
const BIG_SCAN = 20

export function isBigScan(jobs: JobProgress): boolean {
  return jobs.pending > 0 && jobs.total >= BIG_SCAN
}
