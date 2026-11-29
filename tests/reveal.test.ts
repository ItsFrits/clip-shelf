import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeReveal, REVEAL_AGAIN_MS } from '../src/main/lib/reveal'

const LAST = Math.max(...REVEAL_AGAIN_MS)

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('makeReveal', () => {
  it('asks again after a moment, so the list can scroll to the file', () => {
    const show = vi.fn()
    makeReveal(show, () => true, true)('a.mp4')
    expect(show).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(LAST)
    expect(show.mock.calls).toEqual(Array(1 + REVEAL_AGAIN_MS.length).fill(['a.mp4']))
  })

  it('drops the repeats of the previous file when another one is asked for', () => {
    const show = vi.fn()
    const reveal = makeReveal(show, () => true, true)
    reveal('a.mp4')
    reveal('b.mp4')
    vi.advanceTimersByTime(LAST)
    expect(show.mock.calls.filter(([p]) => p === 'a.mp4')).toHaveLength(1)
  })

  it('does not ask again for a file that is gone by then', () => {
    const show = vi.fn()
    makeReveal(show, () => false, true)('a.mp4')
    vi.advanceTimersByTime(LAST)
    expect(show).toHaveBeenCalledTimes(1)
  })

  it('asks once where repeating is not needed', () => {
    const show = vi.fn()
    makeReveal(show, () => true, false)('a.mp4')
    vi.advanceTimersByTime(LAST)
    expect(show).toHaveBeenCalledTimes(1)
  })
})
