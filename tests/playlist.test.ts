import { describe, expect, it } from 'vitest'
import { clipAfterRemoval, neighbourClip, presentClips } from '../src/shared/playlist'

const list = ['a', 'b', 'c', 'd']
const without =
  (...gone: string[]) =>
  (key: string): boolean =>
    !gone.includes(key)

describe('presentClips', () => {
  it('leaves out clips that left the library, so the count drops', () => {
    expect(presentClips(list, without('b'))).toEqual(['a', 'c', 'd'])
  })
})

describe('neighbourClip', () => {
  it('gives the clip before or after', () => {
    expect(neighbourClip(list, 'b', 1, without())).toBe('c')
    expect(neighbourClip(list, 'b', -1, without())).toBe('a')
  })

  it('skips clips that are gone', () => {
    expect(neighbourClip(list, 'a', 1, without('b', 'c'))).toBe('d')
    expect(neighbourClip(list, 'd', -1, without('b', 'c'))).toBe('a')
  })

  it('gives nothing at the ends or for a clip that is not in the list', () => {
    expect(neighbourClip(list, 'd', 1, without())).toBeNull()
    expect(neighbourClip(list, 'a', -1, without())).toBeNull()
    expect(neighbourClip(list, 'x', 1, without())).toBeNull()
  })
})

describe('clipAfterRemoval', () => {
  it('goes to the next clip', () => {
    expect(clipAfterRemoval(list, 'b', without())).toBe('c')
  })

  it('goes back to the previous clip when the removed one was the last', () => {
    expect(clipAfterRemoval(list, 'd', without())).toBe('c')
    expect(clipAfterRemoval(list, 'b', without('c', 'd'))).toBe('a')
  })

  it('gives nothing when no other clip is left', () => {
    expect(clipAfterRemoval(['a'], 'a', without())).toBeNull()
  })
})
