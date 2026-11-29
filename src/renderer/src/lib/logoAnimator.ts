// Moves the clips of one drawn logo. It changes the SVG directly, so React does not render again for
// every frame. Starting something new begins with cancel(), which ends whatever was moving.

import { LOGO_CLIPS, LOGO_VIEWBOX } from '@shared/logo'
import {
  EASE,
  clipTransform,
  dozePoses,
  restPose,
  tippedPoses,
  type ClipPose,
  type Easing
} from '@shared/logoMotion'

const CLIPS = LOGO_CLIPS.map((_, i) => i)

export class LogoAnimator {
  private run = 0
  private poses = CLIPS.map(restPose)
  private readonly parts: SVGGElement[]

  /** `time` turns a duration at normal speed into the one to use. */
  constructor(
    private readonly svg: SVGSVGElement,
    private readonly time: (ms: number) => number
  ) {
    this.parts = LOGO_CLIPS.map((c) => svg.querySelector<SVGGElement>(`[data-part="${c.id}"]`)!)
  }

  /** Stops what is moving, where it is. */
  cancel(): void {
    this.run++
  }

  /** Stands every clip in its place at once. */
  reset(): void {
    this.poses = CLIPS.map(restPose)
    CLIPS.forEach((i) => this.draw(i))
  }

  /** Resolves with false when something else took over in the meantime. */
  wait(ms: number): Promise<boolean> {
    const run = this.run
    return new Promise((done) => setTimeout(() => done(run === this.run), this.time(ms)))
  }

  private draw(i: number): void {
    this.parts[i].setAttribute('transform', clipTransform(LOGO_CLIPS[i], this.poses[i]))
    this.parts[i].setAttribute('opacity', String(this.poses[i].opacity))
  }

  private tween(
    i: number,
    to: Partial<ClipPose>,
    ms: number,
    ease: Easing = EASE.out,
    { delay = 0, hop = 0 } = {}
  ): Promise<boolean> {
    const run = this.run
    return new Promise((done) => {
      setTimeout(() => {
        if (run !== this.run) return done(false)
        const from = { ...this.poses[i] }
        const length = this.time(ms)
        let start: number | null = null
        const step = (now: number): void => {
          if (run !== this.run) return done(false)
          start ??= now
          const t = length > 0 ? Math.min(1, (now - start) / length) : 1
          const pose = this.poses[i]
          for (const key of Object.keys(to) as (keyof ClipPose)[])
            pose[key] = from[key] + (to[key]! - from[key]) * ease(t)
          if (hop) pose.dy = from.dy - hop * Math.sin(Math.PI * t)
          this.draw(i)
          if (t < 1) requestAnimationFrame(step)
          else done(true)
        }
        requestAnimationFrame(step)
      }, this.time(delay))
    })
  }

  private async all(moves: Promise<boolean>[]): Promise<boolean> {
    return (await Promise.all(moves)).every(Boolean)
  }

  standUp(): Promise<boolean> {
    return this.all(CLIPS.map((i) => this.tween(i, restPose(i), 520, EASE.back, { delay: i * 60 })))
  }

  /** The right clip gives a push and the others shift a little. */
  async push(): Promise<boolean> {
    if (!(await this.tween(3, { lean: 21 }, 140))) return false
    const poses = tippedPoses(0, 0)
    void this.tween(2, { lean: poses[2].lean + 5 }, 160, EASE.out, { delay: 40 })
    if (!(await this.tween(1, poses[1], 200, EASE.out, { delay: 80 }))) return false
    return this.all([
      this.tween(2, poses[2], 260, EASE.back),
      this.tween(3, poses[3], 300, EASE.back)
    ])
  }

  /** The whole row tips over to the left. */
  tipOver(): Promise<boolean> {
    const poses = tippedPoses(0, 21)
    return this.all(
      CLIPS.map((i) => this.tween(i, poses[i], 480, EASE.bounce, { delay: (3 - i) * 70 }))
    )
  }

  /** The row goes further, until the left clip is about to drop off. */
  fallFurther(): Promise<boolean> {
    const poses = tippedPoses(0, 48)
    return this.all(
      CLIPS.map((i) => this.tween(i, poses[i], 260, EASE.fall, { delay: (3 - i) * 50 }))
    )
  }

  /** Without the left clip the others slump, get up, and a new one drops in. */
  async recover(): Promise<boolean> {
    this.poses[0].opacity = 0
    this.draw(0)
    const others = [1, 2, 3]
    const slumped = tippedPoses(1, 26)
    const slump = others.map((i) =>
      this.tween(i, slumped[i], 450, EASE.bounce, { delay: (i - 1) * 60 })
    )
    if (!(await this.all(slump)) || !(await this.wait(500))) return false
    const up = others.map((i) =>
      this.tween(i, restPose(i), 520, EASE.back, { delay: (i - 1) * 60 })
    )
    if (!(await this.all(up))) return false
    Object.assign(this.poses[0], restPose(0), { dy: -70, opacity: 0 })
    this.draw(0)
    void this.tween(0, { opacity: 1 }, 60)
    return this.tween(0, { dy: 0 }, 500, EASE.bounce)
  }

  /** The clips fall onto the shelf one by one. */
  dropOntoShelf(gap: number): Promise<boolean> {
    CLIPS.forEach((i) => {
      Object.assign(this.poses[i], restPose(i), { dy: -90, opacity: 0 })
      this.draw(i)
    })
    return this.all(
      CLIPS.map((i) => {
        void this.tween(i, { opacity: 1 }, 100, EASE.out, { delay: i * gap })
        return this.tween(i, { dy: 0 }, 520, EASE.bounce, { delay: i * gap })
      })
    )
  }

  /** The clips jump one after another: squash, stretch, hop and land. Straight up and down. */
  jump(): Promise<boolean> {
    const one = async (i: number): Promise<boolean> => {
      if (!(await this.tween(i, { stretch: 0.82 }, 110, EASE.out, { delay: i * 80 }))) return false
      void this.tween(i, { stretch: 1.08 }, 140)
      if (!(await this.tween(i, {}, 460, EASE.out, { hop: 34 }))) return false
      if (!(await this.tween(i, { stretch: 0.88 }, 80))) return false
      return this.tween(i, { stretch: 1 }, 220, EASE.back)
    }
    return this.all(CLIPS.map(one))
  }

  /** The two leaning clips slowly slide down. */
  slideDown(): Promise<boolean> {
    return this.all(dozePoses().map(({ index, ...to }) => this.tween(index, to, 3200)))
  }

  /** Back up from dozing, with a small start. */
  wake(): Promise<boolean> {
    return this.all([2, 3].map((i) => this.tween(i, restPose(i), 380, EASE.back, { hop: 14 })))
  }

  /** Where the left clip is on the screen, for the copy that falls off. */
  leftClip(): { box: DOMRect; lean: number; scale: number } {
    const viewWidth = Number(LOGO_VIEWBOX.split(' ')[2])
    return {
      box: this.parts[0].querySelector('rect')!.getBoundingClientRect(),
      lean: this.poses[0].lean,
      scale: this.svg.getBoundingClientRect().width / viewWidth
    }
  }
}
