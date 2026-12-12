import { describe, expect, it } from 'vitest'
import {
  addHighlight,
  applyMarks,
  countedTag,
  hasMarks,
  highlightAt,
  markedPart,
  playPart,
  withinPart,
  marksAfterTagChange,
  matchingNotes,
  mergeClipTags,
  momentCounts,
  moveMark,
  nextUnmarked,
  NO_MARKS,
  NOTE_MAX,
  notesOnMoments,
  partLength,
  partTotals,
  removeMark,
  sanitizeClipMarks,
  sanitizeMarks,
  setMomentNote,
  setMomentTag,
  stepToMark,
  tagsOnMoments,
  toggleEnd,
  toggleGoal,
  toggleStart
} from '../src/shared/marks'
import type { ClipMarks, ClipUser } from '../src/shared/types'
import { applyPatch, EMPTY_CLIP_USER, isDefaultClipUser, tagsPutOn } from '../src/shared/userLogic'

const clip = (extra: Partial<ClipUser> = {}): ClipUser => ({ ...EMPTY_CLIP_USER, ...extra })
const highlight = (ms: number, tagId?: string): ClipMarks['moments'][number] => ({
  type: 'highlight',
  ms,
  ...(tagId ? { tagId } : {})
})

describe('begin and end', () => {
  it('sets a mark, moves it when set elsewhere and removes it on the same spot', () => {
    const a = toggleStart(NO_MARKS, 5000)
    expect(a).toEqual({ startMs: 5000, moments: [] })
    expect(toggleStart(a, 7000).startMs).toBe(7000)
    expect(toggleStart(a, 5250).startMs).toBeUndefined()
    expect(toggleStart(a, 4750).startMs).toBeUndefined()
    expect(toggleStart(a, 5251).startMs).toBe(5251)
    expect(toggleEnd(toggleEnd(NO_MARKS, 9000), 9100)).toEqual({ moments: [] })
  })

  it('removes the end when the begin is set at or after it', () => {
    const m = { startMs: 1000, endMs: 5000, moments: [] }
    expect(toggleStart(m, 5000)).toEqual({ startMs: 5000, moments: [] })
    expect(toggleStart(m, 8000)).toEqual({ startMs: 8000, moments: [] })
  })

  it('removes the begin when the end is set at or before it', () => {
    const m = { startMs: 4000, endMs: 9000, moments: [] }
    expect(toggleEnd(m, 4000)).toEqual({ endMs: 4000, moments: [] })
    expect(toggleEnd(m, 100)).toEqual({ endMs: 100, moments: [] })
  })
})

describe('goal and highlights', () => {
  it('keeps one goal, which moves with its tag', () => {
    const first = setMomentTag(toggleGoal(NO_MARKS, 8000), 0, 't')
    const moved = toggleGoal(first, 12000)
    expect(moved.moments).toEqual([{ type: 'goal', ms: 12000, tagId: 't' }])
    expect(toggleGoal(moved, 12100).moments).toEqual([])
  })

  it('keeps moments in the order they happen', () => {
    const goal = toggleGoal(NO_MARKS, 5000)
    const { marks, index } = addHighlight(goal, 2000, 't')
    expect(index).toBe(0)
    expect(marks.moments).toEqual([highlight(2000, 't'), { type: 'goal', ms: 5000 }])
  })

  it('finds the closest highlight on a spot, never the goal', () => {
    const m = { moments: [highlight(1000), highlight(1300), { type: 'goal' as const, ms: 3000 }] }
    expect(highlightAt(m, 1200)).toBe(1)
    expect(highlightAt(m, 900)).toBe(0)
    expect(highlightAt(m, 2000)).toBe(-1)
    expect(highlightAt(m, 3000)).toBe(-1)
  })

  it('removes one mark', () => {
    const m = { startMs: 1, endMs: 9, moments: [highlight(2), highlight(3)] }
    expect(removeMark(m, { kind: 'start' })).toEqual({ endMs: 9, moments: m.moments })
    expect(removeMark(m, { kind: 'end' })).toEqual({ startMs: 1, moments: m.moments })
    expect(removeMark(m, { kind: 'moment', index: 0 }).moments).toEqual([highlight(3)])
  })
})

describe('dragging a mark', () => {
  const m = { startMs: 2000, endMs: 8000, moments: [highlight(3000, 't'), highlight(5000)] }

  it('keeps the begin before the end', () => {
    expect(moveMark(m, { kind: 'start' }, 9000).startMs).toBe(7999)
    expect(moveMark(m, { kind: 'end' }, 1000).endMs).toBe(2001)
    expect(moveMark(m, { kind: 'start' }, -50).startMs).toBe(0)
  })

  it('moves a moment past another one and keeps the order', () => {
    expect(moveMark(m, { kind: 'moment', index: 0 }, 6000.4).moments).toEqual([
      highlight(5000),
      highlight(6000, 't')
    ])
  })
})

describe('tags follow the moments', () => {
  const withReset = (tags: string[] = []): ClipUser =>
    applyMarks(clip({ tags }), { moments: [highlight(1000, 'reset')] })

  it('puts the tag of a moment on the clip', () => {
    const u = withReset(['other'])
    expect(u.tags).toEqual(['other', 'reset'])
    expect(u.marks?.momentOnlyTags).toEqual(['reset'])
  })

  it('takes it off with the last moment', () => {
    const two = applyMarks(withReset(), {
      ...withReset().marks!,
      moments: [highlight(1000, 'reset'), highlight(2000, 'reset')]
    })
    const one = applyMarks(two, removeMark(two.marks!, { kind: 'moment', index: 0 }))
    expect(one.tags).toEqual(['reset'])
    const none = applyMarks(one, removeMark(one.marks!, { kind: 'moment', index: 0 }))
    expect(none.tags).toEqual([])
    expect(none.marks).toBeUndefined()
  })

  it('keeps a tag that was on the clip before the moment', () => {
    const u = withReset(['reset'])
    expect(u.marks?.momentOnlyTags).toBeUndefined()
    expect(applyMarks(u, NO_MARKS).tags).toEqual(['reset'])
  })

  it('keeps a tag that is added by hand after the moment', () => {
    const u = applyPatch(withReset(), { addTags: ['reset'] })
    expect(u.marks?.momentOnlyTags).toBeUndefined()
    expect(applyPatch(u, { marks: NO_MARKS }).tags).toEqual(['reset'])
  })

  it('takes the tag off the moments when it is taken off the clip by hand', () => {
    const u = applyPatch(withReset(), { removeTags: ['reset'] })
    expect(u.tags).toEqual([])
    expect(u.marks).toEqual({ moments: [highlight(1000)] })
  })

  it('leaves the marks alone when other things change', () => {
    const u = withReset()
    expect(applyPatch(u, { set: { rating: 4 } }).marks).toEqual(u.marks)
    expect(marksAfterTagChange(u.marks!, ['x'], ['y'])).toEqual(u.marks)
  })
})

describe('marks in a patch', () => {
  it('counts a marked clip as watched, and keeps it', () => {
    const u = applyPatch(EMPTY_CLIP_USER, { marks: { startMs: 10, moments: [] } })
    expect(u.watched).toBe(true)
    expect(isDefaultClipUser({ ...u, watched: false })).toBe(false)
  })

  it('has nothing left when the last mark goes', () => {
    const u = applyPatch(EMPTY_CLIP_USER, { marks: { startMs: 10, moments: [] } })
    const gone = applyPatch(u, { marks: NO_MARKS })
    expect('marks' in gone).toBe(false)
  })

  it('lets undo set the marks back to none', () => {
    const u = applyPatch(EMPTY_CLIP_USER, { marks: { moments: [highlight(5, 't')] } })
    const undone = applyPatch(u, { set: { ...EMPTY_CLIP_USER, marks: undefined } })
    expect(isDefaultClipUser(undone)).toBe(true)
    expect('marks' in undone).toBe(false)
  })

  it('tells which tags it put on the clip', () => {
    const marks = { moments: [highlight(5, 't')] }
    const u = applyPatch(EMPTY_CLIP_USER, { marks })
    expect(tagsPutOn(EMPTY_CLIP_USER, u, { marks })).toEqual(['t'])
    expect(tagsPutOn(u, u, { marks })).toEqual([])
    expect(tagsPutOn(u, u, { addTags: ['a'] })).toEqual(['a'])
  })
})

describe('notes on moments', () => {
  const m = { moments: [highlight(1, 't'), highlight(2)] }
  const noted = (...notes: string[]): ClipUser =>
    clip({ marks: { moments: notes.map((note, i) => ({ ...highlight(i), note })) } })

  it('puts a note on a moment and takes it off again', () => {
    const a = setMomentNote(m, 0, '  pass ')
    expect(a.moments[0]).toEqual({ ...highlight(1, 't'), note: 'pass' })
    expect(a.moments[1]).toEqual(highlight(2))
    expect(setMomentNote(a, 0, '  ').moments[0]).toEqual(highlight(1, 't'))
    expect(setMomentNote(m, 0, 'x'.repeat(200)).moments[0].note).toHaveLength(NOTE_MAX)
  })

  it('keeps the note when the tag changes, the goal moves or a tag is deleted', () => {
    const goal = setMomentNote(toggleGoal(NO_MARKS, 1000), 0, 'shot')
    expect(toggleGoal(setMomentTag(goal, 0, 't'), 5000).moments).toEqual([
      { type: 'goal', ms: 5000, tagId: 't', note: 'shot' }
    ])
    const u = applyMarks(clip(), setMomentNote(m, 0, 'pass'))
    expect(mergeClipTags(u, new Set(['t']), null).marks?.moments[0]).toEqual({
      ...highlight(1),
      note: 'pass'
    })
  })

  it('reads notes from disk and drops what is not text', () => {
    const raw = {
      moments: [
        { type: 'highlight', ms: 1, note: ' pass ' },
        { type: 'highlight', ms: 2, note: 5 },
        { type: 'highlight', ms: 3, note: '' }
      ]
    }
    expect(sanitizeMarks(raw, [])?.moments).toEqual([
      { ...highlight(1), note: 'pass' },
      highlight(2),
      highlight(3)
    ])
  })

  it('knows the notes used before, the most used first', () => {
    const clips = { a: noted('shot', 'Pass'), b: noted('pass', 'bump'), c: clip() }
    expect(notesOnMoments(clips)).toEqual(['Pass', 'bump', 'shot'])
  })

  it('offers notes that match what is typed, those that start with it first', () => {
    const notes = ['second pass', 'pass', 'shot', 'passing shot']
    expect(matchingNotes(notes, 'pa')).toEqual(['pass', 'passing shot', 'second pass'])
    expect(matchingNotes(notes, 'Pass')).toEqual(['passing shot', 'second pass'])
    expect(matchingNotes(notes, '', 2)).toEqual(['second pass', 'pass'])
    expect(matchingNotes(notes, 'zzz')).toEqual([])
  })
})

describe('merging and deleting tags', () => {
  const u = clip({
    tags: ['hand', 'auto'],
    marks: { moments: [highlight(1, 'auto'), highlight(2, 'hand')], momentOnlyTags: ['auto'] }
  })

  it('moves the moments to the tag that stays', () => {
    const merged = mergeClipTags(u, new Set(['auto']), 'new')
    expect(merged.tags).toEqual(['hand', 'new'])
    expect(merged.marks?.moments).toEqual([highlight(1, 'new'), highlight(2, 'hand')])
    expect(merged.marks?.momentOnlyTags).toEqual(['new'])
  })

  it('counts the tag that stays as added by hand when one of them was', () => {
    const merged = mergeClipTags(u, new Set(['auto']), 'hand')
    expect(merged.tags).toEqual(['hand'])
    expect(merged.marks?.momentOnlyTags).toBeUndefined()
  })

  it('leaves the moments without a tag when the tag is deleted', () => {
    const gone = mergeClipTags(u, new Set(['auto', 'hand']), null)
    expect(gone.tags).toEqual([])
    expect(gone.marks).toEqual({ moments: [highlight(1), highlight(2)] })
  })

  it('gives back the same clip when it does not have the tag', () => {
    expect(mergeClipTags(u, new Set(['x']), 'y')).toBe(u)
    const plain = clip({ tags: ['a'] })
    expect(mergeClipTags(plain, new Set(['a']), 'b').tags).toEqual(['b'])
  })
})

describe('reading marks from disk', () => {
  it('drops what makes no sense', () => {
    const raw = {
      startMs: 5000,
      endMs: 4000,
      moments: [
        { type: 'goal', ms: 9000.6, tagId: 'a' },
        { type: 'goal', ms: 100 },
        { type: 'highlight', ms: 200, tagId: 'not on the clip' },
        { type: 'save', ms: 300 },
        { type: 'highlight', ms: -1 },
        { type: 'highlight', ms: 'soon' },
        null
      ],
      momentOnlyTags: ['a', 'a', 'unused', 3]
    }
    expect(sanitizeMarks(raw, ['a'])).toEqual({
      startMs: 5000,
      moments: [highlight(200), { type: 'goal', ms: 9001, tagId: 'a' }],
      momentOnlyTags: ['a']
    })
  })

  it('gives nothing when nothing is left', () => {
    expect(sanitizeMarks(null, [])).toBeUndefined()
    expect(sanitizeMarks('x', [])).toBeUndefined()
    expect(sanitizeMarks({ moments: 'x', startMs: NaN }, [])).toBeUndefined()
  })

  it('only touches clips that have marks', () => {
    const plain = { a: clip({ rating: 1 }) }
    expect(sanitizeClipMarks(plain)).toBe(plain)
    const bad = { b: clip({ marks: { moments: [] } }) }
    expect('marks' in sanitizeClipMarks(bad).b).toBe(false)
  })
})

describe('counts and steps', () => {
  const m = { startMs: 1000, endMs: 9000, moments: [highlight(3000, 't'), highlight(4000, 't')] }

  it('counts moments per tag and shows the number from two on', () => {
    expect(momentCounts(m).get('t')).toBe(2)
    expect(momentCounts(undefined).size).toBe(0)
    expect(countedTag('Flip reset', 5)).toBe('Flip reset ×5')
    expect(countedTag('Flip reset', 1)).toBe('Flip reset')
    expect(countedTag('Flip reset', undefined)).toBe('Flip reset')
    expect(tagsOnMoments({ a: clip({ marks: m }), b: clip() })).toEqual(new Set(['t']))
  })

  it('steps to the next and previous mark', () => {
    expect(stepToMark(m, 0, 1, 20)).toBe(1000)
    expect(stepToMark(m, 3000, 1, 20)).toBe(4000)
    expect(stepToMark(m, 3000, -1, 20)).toBe(1000)
    expect(stepToMark(m, 3300, -1, 500)).toBe(1000)
    expect(stepToMark(m, 9000, 1, 20)).toBeNull()
    expect(stepToMark(m, 1000, -1, 20)).toBeNull()
    expect(stepToMark(undefined, 0, 1, 20)).toBeNull()
  })
})

describe('the marked part', () => {
  it('runs to the end or from the start when one side is missing', () => {
    expect(markedPart({ startMs: 4000, moments: [] }, 30000)).toEqual({
      startMs: 4000,
      endMs: 30000
    })
    expect(markedPart({ endMs: 4000, moments: [] }, 30000)).toEqual({ startMs: 0, endMs: 4000 })
    expect(markedPart({ moments: [highlight(1)] }, 30000)).toBeNull()
    expect(markedPart(undefined, 30000)).toBeNull()
  })

  it('knows its length', () => {
    expect(partLength({ startMs: 4000, endMs: 9500, moments: [] }, 30000)).toBe(5500)
    expect(partLength({ startMs: 4000, moments: [] }, undefined)).toBeNull()
    expect(partLength({ endMs: 4000, moments: [] }, undefined)).toBe(4000)
    expect(partLength(undefined, 30000)).toBeNull()
  })

  it('adds up the parts and counts the clips without one', () => {
    const lengths: Record<string, number | null> = { a: 5000, b: null, c: 7000 }
    const totals = partTotals(['a', 'b', 'c'], (k) => lengths[k])
    expect(totals.totalMs).toBe(12000)
    expect(totals.without).toBe(1)
    expect([...totals.upTo]).toEqual([
      ['a', 5000],
      ['c', 12000]
    ])
  })

  it('knows when a clip has marks', () => {
    expect(hasMarks(undefined)).toBe(false)
    expect(hasMarks(NO_MARKS)).toBe(false)
    expect(hasMarks({ endMs: 1, moments: [] })).toBe(true)
    expect(hasMarks({ moments: [highlight(1)] })).toBe(true)
  })
})

describe('playing only the marked part', () => {
  it('gives the part in seconds, running to the end without an end mark', () => {
    expect(playPart({ startMs: 4000, endMs: 9000, moments: [] }, 30)).toEqual({ from: 4, to: 9 })
    expect(playPart({ startMs: 4000, moments: [] }, 30)).toEqual({ from: 4, to: 30 })
    expect(playPart({ endMs: 9000, moments: [] }, 30)).toEqual({ from: 0, to: 9 })
  })

  it('has no part without marks or before the length is known', () => {
    expect(playPart(undefined, 30)).toBeNull()
    expect(playPart({ moments: [] }, 30)).toBeNull()
    expect(playPart({ startMs: 4000, moments: [] }, 0)).toBeNull()
    expect(playPart({ startMs: 4000, moments: [] }, Number.NaN)).toBeNull()
  })

  it('keeps a jump inside the part, or inside the video without one', () => {
    const part = { from: 4, to: 9 }
    expect(withinPart(part, 30, 1)).toBe(4)
    expect(withinPart(part, 30, 6)).toBe(6)
    expect(withinPart(part, 30, 20)).toBe(9)
    expect(withinPart(null, 30, -5)).toBe(0)
    expect(withinPart(null, 30, 40)).toBe(30)
  })
})

describe('nextUnmarked', () => {
  const keys = ['a', 'b', 'c', 'd']
  const marked = new Set(['a', 'c'])
  const is = (k: string): boolean => marked.has(k)

  it('starts at the first clip without marks', () => {
    expect(nextUnmarked(keys, is, null)).toBe('b')
  })

  it('goes on after the open clip and round to the start', () => {
    expect(nextUnmarked(keys, is, 'b')).toBe('d')
    expect(nextUnmarked(keys, is, 'c')).toBe('d')
    expect(nextUnmarked(keys, is, 'd')).toBe('b')
    expect(nextUnmarked(keys, is, 'not in the list')).toBe('b')
  })

  it('gives nothing when only the open clip is left', () => {
    expect(nextUnmarked(['a', 'b'], is, 'b')).toBeNull()
    expect(nextUnmarked(['a', 'c'], is, null)).toBeNull()
  })
})
