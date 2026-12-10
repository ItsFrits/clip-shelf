import { describe, expect, it } from 'vitest'
import { buildMontage, type MontageFile } from '../src/shared/montage'
import type { ClipUser, Tag } from '../src/shared/types'
import { EMPTY_CLIP_USER } from '../src/shared/userLogic'

const tags: Tag[] = [{ id: 'fr', name: 'Flip reset' }]
const clips: Record<string, ClipUser> = {
  a: {
    ...EMPTY_CLIP_USER,
    rating: 5,
    tags: ['fr', 'a tag that is gone'],
    marks: {
      startMs: 8500,
      endMs: 14200,
      moments: [
        { type: 'highlight', ms: 9800, tagId: 'fr' },
        { type: 'highlight', ms: 10550, tagId: 'fr' },
        { type: 'goal', ms: 12220 }
      ],
      momentOnlyTags: ['fr']
    }
  }
}
const file = (key: string): MontageFile => ({
  file: `D:\\Clips\\${key}.mp4`,
  audioFile: null,
  durationMs: 30000,
  fps: 60
})
const project = {
  name: 'Montage 5',
  clipKeys: ['a', 'b', 'c', 'd', 'e'],
  order: ['a', 'b', 'c', 'd'],
  skipped: ['c']
}

describe('the montage file', () => {
  it('has the shape that scripts depend on', () => {
    const { montage } = buildMontage({ ...project, order: ['a'] }, clips, tags, () =>
      file('example')
    )
    expect(JSON.parse(JSON.stringify(montage))).toStrictEqual({
      format: 'clip-shelf-montage',
      version: 1,
      project: 'Montage 5',
      clips: [
        {
          rank: 1,
          file: 'D:\\Clips\\example.mp4',
          audioFile: null,
          durationMs: 30000,
          fps: 60,
          rating: 5,
          tags: ['Flip reset'],
          marks: {
            startMs: 8500,
            endMs: 14200,
            moments: [
              { type: 'highlight', ms: 9800, tag: 'Flip reset' },
              { type: 'highlight', ms: 10550, tag: 'Flip reset' },
              { type: 'goal', ms: 12220 }
            ]
          }
        }
      ]
    })
  })

  it('takes the clips of the video in order and counts what is left out', () => {
    const res = buildMontage(project, clips, tags, (k) => (k === 'b' ? null : file(k)))
    // c is left out on purpose, e has no place, b cannot be reached.
    expect(res.montage.clips.map((c) => [c.rank, c.file])).toEqual([
      [1, 'D:\\Clips\\a.mp4'],
      [2, 'D:\\Clips\\d.mp4']
    ])
    expect(res.unplaced).toBe(1)
    expect(res.unreachable).toBe(1)
  })

  it('writes a clip without anything known', () => {
    const { montage } = buildMontage({ ...project, order: ['d'] }, clips, tags, () => ({
      file: 'x.mp4',
      audioFile: 'x.m4a'
    }))
    expect(montage.clips[0]).toStrictEqual({
      rank: 1,
      file: 'x.mp4',
      audioFile: 'x.m4a',
      durationMs: null,
      fps: null,
      rating: 0,
      tags: [],
      marks: { moments: [] }
    })
  })

  it('gives the note of a moment when it has one', () => {
    const noted = {
      a: {
        ...EMPTY_CLIP_USER,
        marks: { moments: [{ type: 'highlight' as const, ms: 5, note: 'pass' }] }
      }
    }
    const { montage } = buildMontage({ ...project, order: ['a'] }, noted, tags, file)
    expect(montage.clips[0].marks.moments).toStrictEqual([
      { type: 'highlight', ms: 5, note: 'pass' }
    ])
  })

  it('leaves out a begin or end that is not set', () => {
    const only = { a: { ...EMPTY_CLIP_USER, marks: { endMs: 5, moments: [] } } }
    const { montage } = buildMontage({ ...project, order: ['a'] }, only, tags, file)
    expect(montage.clips[0].marks).toStrictEqual({ endMs: 5, moments: [] })
  })
})
