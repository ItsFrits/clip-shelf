import type { AnimationMode, AnimationSpeed } from '@shared/types'

const MOTION_KEY = 'clipShelf.motion'

/** Keeps the Animations settings for the next start, where they are needed before they are read. */
export function storeMotion(mode: AnimationMode, speed: AnimationSpeed): void {
  try {
    localStorage.setItem(MOTION_KEY, JSON.stringify({ mode, speed }))
  } catch {
    // Without storage the next loading screen follows the system setting.
  }
}

export function storedMotion(): string | null {
  try {
    return localStorage.getItem(MOTION_KEY)
  } catch {
    return null
  }
}

/**
 * A duration in milliseconds for animations driven from code, following the Animations settings:
 * 0 when animations are off, scaled by the speed setting otherwise.
 */
export function motionMs(base: number): number {
  const root = document.documentElement
  if (root.dataset.anim === 'off') return 0
  const scale = parseFloat(root.style.getPropertyValue('--anim-scale'))
  return base * (Number.isFinite(scale) ? scale : 1)
}
