import { describe, expect, it } from 'vitest'
import { LOGO_CLIPS } from '../src/shared/logo'
import {
  EASE,
  clipGap,
  clipTransform,
  dozePoses,
  dropKeyframes,
  isBigScan,
  restPose,
  tippedPoses
} from '../src/shared/logoMotion'

const gapAt = (poses: { lean: number; dx: number }[], i: number): number =>
  clipGap(LOGO_CLIPS[i - 1], poses[i - 1], LOGO_CLIPS[i], poses[i])

describe('tipping over', () => {
  // The four moments of the easter egg: pushed, tipped over, falling, and slumped without the left one.
  for (const [from, lean] of [
    [0, 0],
    [0, 21],
    [0, 48],
    [1, 26]
  ]) {
    it(`never overlaps and keeps touching with clip ${from} at ${lean} degrees`, () => {
      const poses = tippedPoses(from, lean)
      expect(poses[from]).toEqual({ lean, dx: 0 })
      for (let i = from + 1; i < LOGO_CLIPS.length; i++) {
        expect(gapAt(poses, i)).toBeGreaterThan(-0.6)
        expect(gapAt(poses, i)).toBeLessThan(1)
      }
    })
  }

  it('leans further when the left clip leans further', () => {
    expect(tippedPoses(0, 48)[1].lean).toBeGreaterThan(tippedPoses(0, 21)[1].lean)
  })
})

describe('dozing', () => {
  it('slides the leaning clips down without losing contact', () => {
    const poses = LOGO_CLIPS.map((_, i) => ({ lean: restPose(i).lean, dx: 0 }))
    for (const { index, lean, dx } of dozePoses()) {
      expect(lean).toBeGreaterThan(poses[index].lean)
      poses[index] = { lean, dx }
    }
    for (const i of [2, 3]) {
      expect(gapAt(poses, i)).toBeGreaterThan(-0.6)
      expect(gapAt(poses, i)).toBeLessThan(0.6)
    }
  })
})

describe('clip transforms', () => {
  it('shows the resting pose like the still logo', () => {
    const clip = LOGO_CLIPS[2]
    expect(clipTransform(clip, restPose(2))).toContain(
      `rotate(-14 ${clip.x + clip.radius} ${clip.floor - clip.radius})`
    )
  })

  it('stretches a standing clip around its own middle', () => {
    const clip = LOGO_CLIPS[1]
    const middle = clip.x + clip.width / 2
    expect(clipTransform(clip, { ...restPose(1), stretch: 0.8 })).toContain(
      `translate(${middle} ${clip.floor}) scale(1.2 0.8)`
    )
  })
})

describe('easing', () => {
  it('starts at the start and ends at the end', () => {
    for (const ease of Object.values(EASE)) {
      expect(ease(0)).toBeCloseTo(0)
      expect(ease(1)).toBeCloseTo(1)
    }
  })
})

describe('isBigScan', () => {
  it('only counts a queue of 20 or more that is still busy', () => {
    expect(isBigScan({ pending: 1, total: 1 })).toBe(false)
    expect(isBigScan({ pending: 19, total: 19 })).toBe(false)
    expect(isBigScan({ pending: 20, total: 20 })).toBe(true)
    expect(isBigScan({ pending: 3, total: 400 })).toBe(true)
    expect(isBigScan({ pending: 0, total: 400 })).toBe(false)
  })
})

describe('dropKeyframes', () => {
  it('starts above and unseen, and ends in place', () => {
    const frames = dropKeyframes(60, 0.2)
    expect(frames[0]).toEqual({ offset: 0, transform: 'translateY(-60px)', opacity: 0 })
    expect(frames[frames.length - 1]).toMatchObject({ offset: 1, opacity: 1 })
    const end = frames[frames.length - 1].transform.slice('translateY('.length)
    expect(parseFloat(end)).toBeCloseTo(0)
  })

  it('never goes below the shelf and is fully there after the fade', () => {
    const frames = dropKeyframes(60, 0.2)
    for (const { offset, transform, opacity } of frames) {
      expect(parseFloat(transform.slice('translateY('.length))).toBeLessThanOrEqual(1e-9)
      if (offset >= 0.2) expect(opacity).toBe(1)
    }
  })
})
