import { describe, expect, it } from 'vitest'
import {
  answerRank,
  canNotSure,
  canPick,
  canUndoRank,
  currentMatch,
  neighbourOrder,
  notSure,
  pickCompare,
  questionsForClip,
  questionsLeft,
  rankMeter,
  type RankAnswer,
  type RankInput,
  type RankState,
  searchRange,
  setUseRatings,
  skipRank,
  startRanking,
  undoRank
} from '../src/shared/ranking'

function start(
  input: Partial<RankInput> & { ratings?: Record<string, number>; missing?: string[] } = {}
): RankState {
  const { ratings = {}, missing = [], ...rest } = input
  return startRanking({
    order: [],
    queue: [],
    ratingOf: (k) => ratings[k] ?? 0,
    canCompare: (k) => !missing.includes(k),
    useRatings: true,
    ...rest
  })
}

/** Answer every question with how good the clips really are (a higher score is better). */
function finish(
  state: RankState,
  score: Record<string, number>
): { state: RankState; asked: number } {
  let s = state
  let asked = 0
  for (let match = currentMatch(s); match; match = currentMatch(s)) {
    const a = score[match.key]
    const b = score[match.against]
    s = answerRank(s, a > b ? 'left' : a < b ? 'right' : 'equal')
    asked++
    if (asked > 1000) throw new Error('Ranking does not end')
  }
  return { state: s, asked }
}

const letters = (n: number): string[] => Array.from({ length: n }, (_, i) => `c${i}`)

describe('searchRange', () => {
  it('is everything without a rating or with the shortcut off', () => {
    expect(searchRange([5, 3, 1], 0)).toEqual([0, 3])
    expect(searchRange([5, 3, 1], 5, false)).toEqual([0, 3])
    expect(searchRange([], 4)).toEqual([0, 0])
    expect(searchRange([0, 0], 4)).toEqual([0, 2])
  })

  it('runs from the first to the last clip at most one star away', () => {
    expect(searchRange([5, 5, 3, 3, 1, 1], 3)).toEqual([2, 4])
    expect(searchRange([5, 4, 3, 2, 1], 3)).toEqual([1, 4])
    expect(searchRange([5, 5, 3, 3, 1, 1], 4)).toEqual([0, 4])
  })

  it('takes the whole span when the order was made by hand', () => {
    expect(searchRange([1, 3, 5, 5, 3], 3)).toEqual([1, 5])
    expect(searchRange([5, 3, 1, 5, 1], 5)).toEqual([0, 4])
  })

  it('goes between higher and lower clips when none is close', () => {
    expect(searchRange([5, 5, 1, 1], 3)).toEqual([2, 2])
    expect(searchRange([5, 0, 1], 3)).toEqual([1, 2])
    expect(searchRange([1, 1], 5)).toEqual([0, 0])
    expect(searchRange([5, 5], 1)).toEqual([2, 2])
  })

  it('compares with everything when higher and lower are mixed and none is close', () => {
    expect(searchRange([1, 5], 3)).toEqual([0, 2])
  })
})

describe('ranking', () => {
  it('places the first clip of an empty order without a question', () => {
    const s = start({ queue: ['a'] })
    expect(s.order).toEqual(['a'])
    expect(s.placed).toBe(1)
    expect(currentMatch(s)).toBeNull()
    expect(questionsLeft(s)).toBe(0)
    expect(canUndoRank(s)).toBe(false)
  })

  it('has nothing to do with an empty queue', () => {
    const s = start({ order: ['a'] })
    expect(currentMatch(s)).toBeNull()
    expect(s.order).toEqual(['a'])
    expect(answerRank(s, 'left')).toBe(s)
    expect(skipRank(s)).toBe(s)
    expect(undoRank(s)).toBe(s)
  })

  it('leaves out clips that have a place and doubles in the queue', () => {
    const s = start({ order: ['a'], queue: ['a', 'b', 'b'] })
    expect(s.queue).toEqual(['b'])
  })

  it('asks about the middle clip and puts the new one where the answer says', () => {
    const s = start({ order: ['a', 'b', 'c'], queue: ['x'] })
    expect(currentMatch(s)).toEqual({ key: 'x', against: 'b' })
    expect(finish(s, { a: 3, b: 2, c: 1, x: 4 }).state.order).toEqual(['x', 'a', 'b', 'c'])
    expect(finish(s, { a: 4, b: 3, c: 1, x: 2 }).state.order).toEqual(['a', 'b', 'x', 'c'])
    expect(finish(s, { a: 4, b: 3, c: 2, x: 1 }).state.order).toEqual(['a', 'b', 'c', 'x'])
  })

  it('puts an equal clip right after the one it was compared with', () => {
    const s = answerRank(start({ order: ['a', 'b', 'c'], queue: ['x'] }), 'equal')
    expect(s.order).toEqual(['a', 'b', 'x', 'c'])
    expect(currentMatch(s)).toBeNull()
  })

  it('ends with a full and correct order for every answer path', () => {
    const answers: RankAnswer[] = ['left', 'right', 'equal']
    for (let size = 1; size <= 6; size++) {
      const order = letters(size)
      const walk = (s: RankState, depth: number): void => {
        if (!currentMatch(s)) {
          expect([...s.order].sort()).toEqual([...order, 'x'].sort())
          // The clips that had a place keep their order among each other.
          expect(s.order.filter((k) => k !== 'x')).toEqual(order)
          expect(depth).toBeLessThanOrEqual(Math.ceil(Math.log2(size + 1)))
          return
        }
        for (const a of answers) walk(answerRank(s, a), depth + 1)
      }
      walk(start({ order, queue: ['x'] }), 0)
    }
  })

  it('sorts a whole project from an empty order, best first', () => {
    const clips = letters(42)
    // A fixed scramble of the numbers 0 to 41.
    const score = Object.fromEntries(clips.map((k, i) => [k, (i * 29) % 42]))
    const { state, asked } = finish(start({ queue: clips }), score)
    expect(state.order).toEqual([...clips].sort((a, b) => score[b] - score[a]))
    expect(state.placed).toBe(42)
    expect(asked).toBeLessThan(200)
  })

  it('asks far less with star ratings and still ends in the right order', () => {
    const clips = letters(42)
    const ratings = Object.fromEntries(clips.map((k, i) => [k, 1 + (i % 5)]))
    // The better rating always wins, the number decides between equal ratings.
    const score = Object.fromEntries(clips.map((k, i) => [k, ratings[k] * 100 + ((i * 29) % 42)]))
    const quick = finish(start({ queue: clips, ratings }), score)
    const all = finish(start({ queue: clips, ratings, useRatings: false }), score)
    const best = [...clips].sort((a, b) => score[b] - score[a])
    expect(quick.state.order).toEqual(best)
    expect(all.state.order).toEqual(best)
    expect(quick.asked).toBeLessThan(all.asked)
  })

  it('asks nothing for a clip with no rating close to it', () => {
    const s = start({ order: ['five', 'one'], queue: ['x'], ratings: { five: 5, one: 1, x: 3 } })
    expect(s.order).toEqual(['five', 'x', 'one'])
    expect(currentMatch(s)).toBeNull()
  })

  it('never compares with a clip that is not in the library, and keeps its place', () => {
    const order = ['gone1', 'a', 'gone2', 'b', 'gone3']
    const missing = ['gone1', 'gone2', 'gone3']
    const s = start({ order, queue: ['x'], missing })
    expect(['a', 'b']).toContain(currentMatch(s)!.against)
    const last = finish(s, { a: 3, b: 2, x: 1 }).state
    expect(last.order.filter((k) => k !== 'x')).toEqual(order)
    expect(last.order.indexOf('x')).toBeGreaterThan(last.order.indexOf('b'))
    const first = finish(s, { a: 2, b: 1, x: 3 }).state
    expect(first.order).toEqual(['gone1', 'x', 'a', 'gone2', 'b', 'gone3'])
  })

  it('places without a question when nothing in the order can be shown', () => {
    const s = start({ order: ['gone'], queue: ['x'], missing: ['gone'] })
    expect(s.order).toEqual(['gone', 'x'])
  })

  it('skips a clip and leaves it without a place', () => {
    let s = start({ order: ['a'], queue: ['x', 'y'] })
    s = skipRank(s)
    expect(s.skipped).toBe(1)
    expect(currentMatch(s)).toEqual({ key: 'y', against: 'a' })
    s = answerRank(s, 'left')
    expect(s.order).toEqual(['y', 'a'])
    expect(currentMatch(s)).toBeNull()
  })

  it('undoes one answer at a time, also an insert and a skip', () => {
    const first = start({ order: ['a', 'b', 'c'], queue: ['x', 'y'] })
    const second = answerRank(first, 'left')
    const third = answerRank(second, 'right')
    expect(third.order).toEqual(['a', 'x', 'b', 'c'])
    expect(currentMatch(third)!.key).toBe('y')
    const fourth = skipRank(third)
    expect(currentMatch(fourth)).toBeNull()

    expect(undoRank(fourth)).toEqual(third)
    expect(undoRank(undoRank(fourth))).toEqual(second)
    expect(undoRank(undoRank(undoRank(fourth)))).toEqual(first)
    expect(canUndoRank(first)).toBe(false)
  })

  it('also takes back the clips that got a place without a question', () => {
    const ratings = { five: 5, x: 5, y: 1 }
    const s = start({ order: ['five'], queue: ['x', 'y'], ratings })
    const done = answerRank(s, 'left')
    expect(done.order).toEqual(['x', 'five', 'y'])
    expect(undoRank(done).order).toEqual(['five'])
  })

  it('starts the current clip again when the rating shortcut is switched', () => {
    const ratings = { a: 5, b: 3, c: 1, x: 3 }
    const s = start({ order: ['a', 'b', 'c'], queue: ['x'], ratings, useRatings: false })
    expect(setUseRatings(s, false)).toBe(s)
    const on = setUseRatings(s, true)
    expect(currentMatch(on)).toEqual({ key: 'x', against: 'b' })
    expect([on.lo, on.hi]).toEqual([1, 2])
    const off = setUseRatings(on, false)
    expect([off.lo, off.hi]).toEqual([0, 3])
  })

  it('counts down the questions that are left', () => {
    let s = start({ order: letters(7), queue: ['x', 'y'] })
    expect(questionsLeft(s)).toBe(3 + 4)
    s = answerRank(s, 'left')
    expect(questionsLeft(s)).toBe(2 + 4)
  })
})

describe('pick a clip and Not sure', () => {
  const big = (): RankState => start({ order: letters(9), queue: ['x', 'y'] })

  it('compares with the picked clip and narrows the range around it', () => {
    const s = pickCompare(big(), 'c1')
    expect(currentMatch(s)).toEqual({ key: 'x', against: 'c1' })
    const left = answerRank(s, 'left')
    expect([left.lo, left.hi]).toEqual([0, 1])
    const right = answerRank(s, 'right')
    expect([right.lo, right.hi]).toEqual([2, 9])
    const equal = answerRank(s, 'equal')
    expect(equal.order.slice(0, 3)).toEqual(['c0', 'c1', 'x'])
  })

  it('goes back to the middle after an answer', () => {
    const s = answerRank(pickCompare(big(), 'c1'), 'right')
    expect(s.pivot).toBeNull()
    expect(currentMatch(s)!.against).toBe('c5')
  })

  it('refuses a clip that is ruled out, not in the order or already compared', () => {
    const s = answerRank(big(), 'left')
    expect(canPick(s, 'c6')).toBe(false)
    expect(pickCompare(s, 'c6')).toBe(s)
    expect(pickCompare(s, 'nope')).toBe(s)
    expect(canPick(s, 'c1')).toBe(true)
    const now = currentMatch(s)!.against
    expect(pickCompare(s, now)).toBe(s)
  })

  it('refuses a pick when there is no question', () => {
    const s = start({ order: ['a'], queue: [] })
    expect(canPick(s, 'a')).toBe(false)
    expect(pickCompare(s, 'a')).toBe(s)
  })

  it('always ends in a valid place, whatever clip is picked', () => {
    const order = letters(7)
    const walk = (s: RankState, depth: number): void => {
      if (!currentMatch(s)) {
        expect(s.order.filter((k) => k !== 'x')).toEqual(order)
        expect(depth).toBeLessThanOrEqual(order.length)
        return
      }
      const keys = s.order.filter((k) => canPick(s, k))
      for (const k of keys)
        for (const a of ['left', 'right', 'equal'] as RankAnswer[])
          walk(answerRank(pickCompare(s, k), a), depth + 1)
    }
    walk(start({ order, queue: ['x'] }), 0)
  })

  it('walks Not sure through the neighbours and never leaves the range', () => {
    expect(neighbourOrder(0, 9, 4)).toEqual([4, 3, 5, 2, 6, 1, 7, 0, 8])
    expect(neighbourOrder(2, 5, 2)).toEqual([2, 3, 4])
    expect(neighbourOrder(2, 5, 7)).toEqual([])
    let s = big()
    const seen: string[] = []
    for (let i = 0; i < 10; i++) {
      s = notSure(s)
      seen.push(currentMatch(s)!.against)
    }
    expect(seen).toEqual(['c3', 'c5', 'c2', 'c6', 'c1', 'c7', 'c0', 'c8', 'c4', 'c3'])
  })

  it('rules nothing out by itself', () => {
    const s = notSure(big())
    expect([s.lo, s.hi]).toEqual([0, 9])
    expect(s.order).toEqual(big().order)
  })

  it('splits the range at the neighbour after the answer and starts over', () => {
    const s = answerRank(notSure(big()), 'right')
    expect([s.lo, s.hi]).toEqual([4, 9])
    expect(s.sure).toBeNull()
    expect(notSure(s).pivot).toBe(5)
  })

  it('starts Not sure from the clip that was picked', () => {
    const s = notSure(pickCompare(big(), 'c6'))
    expect(currentMatch(s)!.against).toBe('c5')
  })

  it('does nothing with one clip left, or without a question', () => {
    const one = start({ order: ['a'], queue: ['x'] })
    expect(canNotSure(one)).toBe(false)
    expect(notSure(one)).toBe(one)
    const done = start({ order: ['a', 'b'], queue: [] })
    expect(canNotSure(done)).toBe(false)
    expect(notSure(done)).toBe(done)
    const two = start({ order: ['a', 'b'], queue: ['x'] })
    expect(canNotSure(two)).toBe(true)
    expect(canNotSure(answerRank(big(), 'left'))).toBe(true)
  })

  it('does not go outside the range after the range got smaller', () => {
    let s = answerRank(big(), 'left')
    s = answerRank(s, 'left')
    for (let i = 0; i < 6; i++) {
      s = notSure(s)
      expect(canPick(s, currentMatch(s)!.against)).toBe(true)
    }
  })

  it('undoes Not sure and a pick one press at a time', () => {
    const first = big()
    const second = notSure(first)
    const third = notSure(second)
    const fourth = pickCompare(third, 'c7')
    expect(undoRank(fourth)).toEqual(third)
    expect(undoRank(undoRank(fourth))).toEqual(second)
    expect(undoRank(undoRank(undoRank(fourth)))).toEqual(first)
    expect(currentMatch(undoRank(third))!.against).toBe('c3')
  })

  it('takes the pick back when the rating shortcut is switched', () => {
    const ratings = { c0: 5, c1: 4, c2: 3, x: 3 }
    const s = start({ order: ['c0', 'c1', 'c2'], queue: ['x'], ratings, useRatings: false })
    const on = setUseRatings(pickCompare(s, 'c0'), true)
    expect(on.pivot).toBeNull()
  })

  it('works with clips that are not in the library', () => {
    const s = start({ order: ['g', 'a', 'b', 'c'], queue: ['x'], missing: ['g'] })
    expect(canPick(s, 'g')).toBe(false)
    const m = notSure(s)
    expect(['a', 'b', 'c']).toContain(currentMatch(m)!.against)
  })
})

describe('the rank meter', () => {
  it('numbers the clips and marks the one that is compared', () => {
    const s = start({ order: letters(5), queue: ['x'] })
    const m = rankMeter(s)
    expect(m.clips.map((c) => c.number)).toEqual([1, 2, 3, 4, 5])
    expect(m.clips.map((c) => c.status)).toEqual([
      'possible',
      'possible',
      'compare',
      'possible',
      'possible'
    ])
    expect(m.compare).toBe(2)
    expect(m.gaps).toEqual([true, true, true, true, true, true])
    expect([m.firstPlace, m.lastPlace, m.questions]).toEqual([1, 6, 3])
  })

  it('rules clips out and makes the gap smaller with every answer', () => {
    let s = start({ order: letters(8), queue: ['x'] })
    s = answerRank(s, 'right')
    let m = rankMeter(s)
    expect(m.clips.map((c) => c.status)).toEqual([
      'ruledOut',
      'ruledOut',
      'ruledOut',
      'ruledOut',
      'ruledOut',
      'possible',
      'compare',
      'possible'
    ])
    expect(m.gaps.map(Number)).toEqual([0, 0, 0, 0, 0, 1, 1, 1, 1])
    expect([m.firstPlace, m.lastPlace, m.questions]).toEqual([6, 9, 2])
    s = answerRank(s, 'left')
    m = rankMeter(s)
    expect([m.firstPlace, m.lastPlace, m.questions]).toEqual([6, 7, 1])
  })

  it('tells clips ruled out by the star rating from the others', () => {
    const ratings = { c0: 5, c1: 5, c2: 3, c3: 3, c4: 1, c5: 1, x: 3 }
    const s = start({ order: letters(6), queue: ['x'], ratings })
    const m = rankMeter(s)
    expect(m.clips.map((c) => c.status)).toEqual([
      'ruledOutByStars',
      'ruledOutByStars',
      'possible',
      'compare',
      'ruledOutByStars',
      'ruledOutByStars'
    ])
    expect([m.firstPlace, m.lastPlace]).toEqual([3, 5])
    const after = rankMeter(answerRank(s, 'left'))
    expect(after.clips[3].status).toBe('ruledOut')
    expect(after.clips[0].status).toBe('ruledOutByStars')
    // Without the shortcut nothing is ruled out by stars.
    const all = rankMeter(setUseRatings(s, false))
    expect(all.clips.some((c) => c.status === 'ruledOutByStars')).toBe(false)
  })

  it('shows the clip that got its place, until the next answer', () => {
    let s = start({ order: ['a', 'b', 'c'], queue: ['x', 'y'] })
    expect(rankMeter(s).placed).toBe(-1)
    s = answerRank(answerRank(s, 'right'), 'left')
    // x went between b and c, and y is asked about now.
    let m = rankMeter(s)
    expect(s.order).toEqual(['a', 'b', 'x', 'c'])
    expect(m.placed).toBe(2)
    expect(m.clips[2].placed).toBe(true)
    expect(m.clips.filter((c) => c.placed)).toHaveLength(1)
    s = answerRank(s, 'left')
    m = rankMeter(s)
    expect(m.placed).toBe(-1)
    // Undo brings the marker back too.
    expect(rankMeter(undoRank(s)).placed).toBe(2)
  })

  it('shows a clip placed without a question', () => {
    const s = start({ queue: ['a', 'b'] })
    expect(currentMatch(s)).toEqual({ key: 'b', against: 'a' })
    expect(rankMeter(s).placed).toBe(0)
    const ratings = { five: 5, x: 5, y: 1 }
    const t = answerRank(start({ order: ['five'], queue: ['x', 'y'], ratings }), 'left')
    expect(currentMatch(t)).toBeNull()
    expect(rankMeter(t).placed).toBe(2)
  })

  it('shows placing after equal', () => {
    const s = answerRank(start({ order: letters(3), queue: ['x', 'y'] }), 'equal')
    expect(s.order).toEqual(['c0', 'c1', 'x', 'c2'])
    expect(rankMeter(s).placed).toBe(2)
  })

  it('marks clips that are not in the library and never ranks them as possible', () => {
    const s = start({ order: ['g', 'a', 'b'], queue: ['x'], missing: ['g'] })
    const m = rankMeter(s)
    expect(m.clips[0].status).toBe('missing')
    // The new clip can land before the first clip it can be compared with, or at the end.
    expect(m.gaps[0]).toBe(false)
    expect(m.gaps[1]).toBe(true)
    expect(m.firstPlace).toBe(2)
    expect(m.lastPlace).toBe(4)
  })

  it('follows a picked clip and Not sure', () => {
    const s = pickCompare(start({ order: letters(9), queue: ['x'] }), 'c1')
    expect(rankMeter(s).compare).toBe(1)
    expect(rankMeter(notSure(s)).compare).toBe(0)
  })

  it('is empty when there is no question', () => {
    const m = rankMeter(start({ order: letters(3), queue: [] }))
    expect(m.compare).toBe(-1)
    expect(m.gaps.some(Boolean)).toBe(false)
    expect([m.firstPlace, m.lastPlace, m.questions]).toEqual([0, 0, 0])
    expect(questionsForClip(start({ queue: ['a'] }))).toBe(0)
  })

  it('counts the questions of one clip', () => {
    expect(questionsForClip(start({ order: letters(7), queue: ['x'] }))).toBe(3)
    expect(questionsForClip(start({ order: letters(1), queue: ['x'] }))).toBe(1)
  })
})
