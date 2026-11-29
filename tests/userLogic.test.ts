import { describe, expect, it } from 'vitest'
import {
  applyPatch,
  capitalizeTagName,
  cleanSuggestions,
  clipStatus,
  EMPTY_CLIP_USER,
  markTagsUsed,
  parentDir,
  sortTags,
  stepOption,
  suggestedTags,
  tagCounts,
  tagsFirst,
  trackLevels,
  trackProfileKey,
  whatsNewNotice
} from '../src/shared/userLogic'
import type { Tag } from '../src/shared/types'

describe('applyPatch', () => {
  it('marks a clip as watched when it gets a tag', () => {
    const next = applyPatch(EMPTY_CLIP_USER, { addTags: ['t1'] })
    expect(next.watched).toBe(true)
    expect(clipStatus(next)).toBe('tagged')
  })

  it('marks a clip as watched when it gets a rating or a note', () => {
    expect(applyPatch(EMPTY_CLIP_USER, { set: { rating: 4 } }).watched).toBe(true)
    expect(applyPatch(EMPTY_CLIP_USER, { set: { note: 'nice flick' } }).watched).toBe(true)
  })

  it('does not mark watched for removing things or empty values', () => {
    expect(applyPatch(EMPTY_CLIP_USER, { set: { rating: 0 } }).watched).toBe(false)
    expect(applyPatch(EMPTY_CLIP_USER, { set: { note: '   ' } }).watched).toBe(false)
    expect(applyPatch(EMPTY_CLIP_USER, { removeTags: ['t1'] }).watched).toBe(false)
  })

  it('does not change an existing rating that is only sent again', () => {
    const rated = { ...EMPTY_CLIP_USER, rating: 3 }
    expect(applyPatch(rated, { set: { rating: 3 } }).watched).toBe(false)
  })

  it('lets an explicit watched value win', () => {
    const next = applyPatch(EMPTY_CLIP_USER, { addTags: ['t1'], set: { watched: false } })
    expect(next.watched).toBe(false)
    const seen = { ...EMPTY_CLIP_USER, watched: true }
    expect(applyPatch(seen, { set: { watched: false } }).watched).toBe(false)
  })
})

describe('track profiles', () => {
  it('finds the folder of a file', () => {
    expect(parentDir("D:\\Video's\\OBS\\clip.mp4")).toBe("D:\\Video's\\OBS")
    expect(parentDir('/home/me/OBS/clip.mp4')).toBe('/home/me/OBS')
  })

  it('shares settings between clips in the same folder with the same tracks only', () => {
    const a = trackProfileKey("D:\\Video's\\OBS", ['Game audio', 'Discord'])
    expect(trackProfileKey("d:/video's/obs", ['Game audio', 'Discord'])).toBe(a)
    expect(trackProfileKey("D:\\Video's\\OBS", ['Discord', 'Game audio'])).not.toBe(a)
    expect(trackProfileKey("D:\\Video's\\ReLive", ['Game audio', 'Discord'])).not.toBe(a)
  })
})

describe('trackLevels', () => {
  const file = 'D:\\OBS\\clip.mp4'
  const labels = ['Game audio', 'Microphone']

  it('takes the volumes saved for the folder, then the old ones, then full volume', () => {
    const settings = {
      trackProfiles: {
        [trackProfileKey('D:\\OBS', labels)]: { 'Game audio': { volume: 0.4, muted: true } }
      },
      trackVolumes: { 'Game audio': 0.9, Microphone: 0.7 }
    }
    expect(trackLevels(settings, file, labels)).toEqual([
      { volume: 0.4, muted: true },
      { volume: 0.7, muted: false }
    ])
    expect(trackLevels({ trackProfiles: {}, trackVolumes: {} }, file, ['Audio'])).toEqual([
      { volume: 1, muted: false }
    ])
  })
})

describe('tag suggestions', () => {
  const tags: Tag[] = [
    { id: 'air', name: 'Air dribble', suggests: ['g2a', 'wall'] },
    { id: 'g2a', name: 'Ground to air' },
    { id: 'wall', name: 'Sidewall' },
    { id: 'flick', name: 'Flip reset', suggests: ['air'] }
  ]

  it('suggests the tags that belong to a tag on the clip', () => {
    expect(suggestedTags(['air'], tags).map((t) => t.id)).toEqual(['g2a', 'wall'])
  })

  it('works one way only', () => {
    expect(suggestedTags(['wall'], tags)).toEqual([])
    expect(suggestedTags(['g2a'], tags)).toEqual([])
  })

  it('skips tags that are already on the clip and does not repeat tags', () => {
    expect(suggestedTags(['air', 'g2a'], tags).map((t) => t.id)).toEqual(['wall'])
    const twice: Tag[] = [
      ...tags.slice(0, 3),
      { id: 'flick', name: 'Flip reset', suggests: ['wall', 'air'] }
    ]
    expect(suggestedTags(['air', 'flick'], twice).map((t) => t.id)).toEqual(['wall', 'g2a'])
  })

  it('puts suggestions of the most recently added tag first', () => {
    expect(suggestedTags(['wall', 'flick', 'g2a'], tags).map((t) => t.id)).toEqual(['air'])
    const ids = suggestedTags(['flick', 'air'], tags).map((t) => t.id)
    expect(ids).toEqual(['g2a', 'wall'])
  })

  it('removes and remaps ids after a delete or merge', () => {
    const deleted = cleanSuggestions(
      tags.filter((t) => t.id !== 'g2a'),
      new Set(['g2a']),
      null
    )
    expect(deleted.find((t) => t.id === 'air')?.suggests).toEqual(['wall'])

    const merged = cleanSuggestions(
      tags.filter((t) => t.id !== 'g2a'),
      new Set(['g2a']),
      'wall'
    )
    expect(merged.find((t) => t.id === 'air')?.suggests).toEqual(['wall'])

    const self = cleanSuggestions(
      tags.filter((t) => t.id !== 'air'),
      new Set(['air']),
      'flick'
    )
    expect('suggests' in self.find((t) => t.id === 'flick')!).toBe(false)
  })
})

describe('whatsNewNotice', () => {
  it('shows nothing when the version has not changed', () => {
    expect(whatsNewNotice('0.2.0', '0.2.0', true)).toEqual({ remember: false, notify: false })
  })

  it('points to the release notes after an update', () => {
    expect(whatsNewNotice('0.1.6', '0.2.0', true)).toEqual({ remember: true, notify: true })
  })

  it('treats the first start after this feature arrived as an update when there is data', () => {
    expect(whatsNewNotice('', '0.2.0', true)).toEqual({ remember: true, notify: true })
  })

  it('stays quiet on a brand new install', () => {
    expect(whatsNewNotice('', '0.2.0', false)).toEqual({ remember: true, notify: false })
  })
})

describe('tag sorting', () => {
  const tags: Tag[] = [
    { id: 'a', name: 'Sidewall', usedAt: 100 },
    { id: 'b', name: 'Air dribble', usedAt: 300 },
    { id: 'c', name: 'Flip reset' },
    { id: 'd', name: 'Ceiling shot', usedAt: 200 }
  ]
  const counts = new Map([
    ['a', 5],
    ['b', 5],
    ['d', 9]
  ])
  const names = (mode: 'name' | 'count' | 'recent'): string[] =>
    sortTags(tags, counts, mode).map((t) => t.name)

  it('sorts A-Z', () => {
    expect(names('name')).toEqual(['Air dribble', 'Ceiling shot', 'Flip reset', 'Sidewall'])
  })

  it('sorts by clip count, ties and empty tags A-Z', () => {
    expect(names('count')).toEqual(['Ceiling shot', 'Air dribble', 'Sidewall', 'Flip reset'])
  })

  it('sorts by last use, never used last', () => {
    expect(names('recent')).toEqual(['Air dribble', 'Ceiling shot', 'Sidewall', 'Flip reset'])
  })

  it('does not change the original list', () => {
    const copy = JSON.stringify(tags)
    sortTags(tags, counts, 'recent')
    expect(JSON.stringify(tags)).toBe(copy)
  })

  it('puts the chosen tags first and keeps the order within each group', () => {
    const sorted = sortTags(tags, counts, 'count')
    expect(tagsFirst(sorted, new Set(['c', 'b'])).map((t) => t.name)).toEqual([
      'Air dribble',
      'Flip reset',
      'Ceiling shot',
      'Sidewall'
    ])
  })

  it('gives the same list back when no tag is chosen', () => {
    expect(tagsFirst(tags, new Set())).toBe(tags)
    expect(tagsFirst(tags, new Set(['zzz'])).map((t) => t.name)).toEqual(tags.map((t) => t.name))
  })

  it('marks only the added tags as used', () => {
    const next = markTagsUsed(tags, ['c'], 999)
    expect(next.find((t) => t.id === 'c')?.usedAt).toBe(999)
    expect(next.find((t) => t.id === 'a')?.usedAt).toBe(100)
    expect(markTagsUsed(tags, [], 999)).toBe(tags)
    expect(markTagsUsed(tags, undefined, 999)).toBe(tags)
  })
})

describe('tagCounts', () => {
  const clips = {
    here: { ...EMPTY_CLIP_USER, tags: ['a', 'b'] },
    also: { ...EMPTY_CLIP_USER, tags: ['a'] },
    deleted: { ...EMPTY_CLIP_USER, tags: ['a', 'c'] }
  }

  it('leaves out clips that are not in the library anymore', () => {
    const counts = tagCounts(clips, (k) => k !== 'deleted')
    expect(counts.get('a')).toBe(2)
    expect(counts.get('b')).toBe(1)
    expect(counts.has('c')).toBe(false)
  })
})

describe('capitalizeTagName', () => {
  it('gives a new tag a capital first letter and leaves the rest', () => {
    expect(capitalizeTagName('double tap')).toBe('Double tap')
    expect(capitalizeTagName('own Goal')).toBe('Own Goal')
    expect(capitalizeTagName('élan')).toBe('Élan')
  })

  it('leaves a first word that has a capital of its own', () => {
    expect(capitalizeTagName('iOS')).toBe('iOS')
    expect(capitalizeTagName('xD moment')).toBe('xD moment')
  })

  it('leaves a name that does not start with a letter', () => {
    expect(capitalizeTagName('1v1')).toBe('1v1')
    expect(capitalizeTagName('')).toBe('')
  })
})

describe('stepOption', () => {
  it('goes from the first option up to the last, and from the last down to the first', () => {
    expect(stepOption(0, -1, 5)).toBe(4)
    expect(stepOption(4, 1, 5)).toBe(0)
  })

  it('moves one place in between, and stays at 0 for an empty list', () => {
    expect(stepOption(2, 1, 5)).toBe(3)
    expect(stepOption(2, -1, 5)).toBe(1)
    expect(stepOption(0, 1, 0)).toBe(0)
  })
})
