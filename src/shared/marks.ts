// Montage marks: the part of a clip that has to be in a montage, and the goal and highlights in it.
// All times are in ms from the start of the file. The video files are never changed.

import type { ClipMarks, ClipUser, Moment } from './types'

/** Setting a mark again this close to where it is removes it. */
export const SAME_SPOT_MS = 250

/** The longest note a moment can have. */
export const NOTE_MAX = 80

/** One mark of a clip: the begin, the end, or the moment at this place in the list. */
export type MarkRef = { kind: 'start' } | { kind: 'end' } | { kind: 'moment'; index: number }

export const NO_MARKS: ClipMarks = { moments: [] }

export function hasMarks(m: ClipMarks | undefined): m is ClipMarks {
  return !!m && (m.startMs !== undefined || m.endMs !== undefined || m.moments.length > 0)
}

const sameSpot = (a: number, b: number): boolean => Math.abs(a - b) <= SAME_SPOT_MS

/** Moments are kept in the order they happen. */
function sorted(moments: Moment[]): Moment[] {
  return [...moments].sort((a, b) => a.ms - b.ms)
}

function without<T extends object, K extends keyof T>(obj: T, key: K): Omit<T, K> {
  const next = { ...obj }
  delete next[key]
  return next
}

/** Set the begin here, or remove it when it is already here. An end at or before it goes away. */
export function toggleStart(m: ClipMarks, ms: number): ClipMarks {
  if (m.startMs !== undefined && sameSpot(m.startMs, ms)) return without(m, 'startMs')
  const next = { ...m, startMs: ms }
  return next.endMs !== undefined && next.endMs <= ms ? without(next, 'endMs') : next
}

/** Set the end here, or remove it when it is already here. A begin at or after it goes away. */
export function toggleEnd(m: ClipMarks, ms: number): ClipMarks {
  if (m.endMs !== undefined && sameSpot(m.endMs, ms)) return without(m, 'endMs')
  const next = { ...m, endMs: ms }
  return next.startMs !== undefined && next.startMs >= ms ? without(next, 'startMs') : next
}

/** There is one goal. It moves here with its tag, or goes away when it is already here. */
export function toggleGoal(m: ClipMarks, ms: number): ClipMarks {
  const goal = m.moments.find((x) => x.type === 'goal')
  const rest = m.moments.filter((x) => x !== goal)
  if (goal && sameSpot(goal.ms, ms)) return { ...m, moments: rest }
  return { ...m, moments: sorted([...rest, { ...goal, type: 'goal', ms }]) }
}

/** The place in the list of the highlight on this spot, or -1. */
export function highlightAt(m: ClipMarks, ms: number): number {
  let best = -1
  m.moments.forEach((x, i) => {
    if (x.type !== 'highlight' || !sameSpot(x.ms, ms)) return
    if (best < 0 || Math.abs(x.ms - ms) < Math.abs(m.moments[best].ms - ms)) best = i
  })
  return best
}

/** Add a highlight here. Gives its place in the list too, so a tag can be put on it. */
export function addHighlight(
  m: ClipMarks,
  ms: number,
  tagId?: string
): { marks: ClipMarks; index: number } {
  const added: Moment = { type: 'highlight', ms, ...(tagId ? { tagId } : {}) }
  const moments = sorted([...m.moments, added])
  return { marks: { ...m, moments }, index: moments.indexOf(added) }
}

export function removeMark(m: ClipMarks, ref: MarkRef): ClipMarks {
  if (ref.kind === 'start') return without(m, 'startMs')
  if (ref.kind === 'end') return without(m, 'endMs')
  return { ...m, moments: m.moments.filter((_, i) => i !== ref.index) }
}

/**
 * Drag a mark to another time. The begin and end stop just before each other instead of removing
 * one another, so a drag that goes too far loses nothing.
 */
export function moveMark(m: ClipMarks, ref: MarkRef, ms: number): ClipMarks {
  const at = Math.max(0, Math.round(ms))
  if (ref.kind === 'start')
    return { ...m, startMs: m.endMs === undefined ? at : Math.min(at, Math.max(0, m.endMs - 1)) }
  if (ref.kind === 'end')
    return { ...m, endMs: m.startMs === undefined ? at : Math.max(at, m.startMs + 1) }
  const moved = m.moments[ref.index]
  if (!moved) return m
  return {
    ...m,
    moments: sorted(m.moments.map((x, i) => (i === ref.index ? { ...x, ms: at } : x)))
  }
}

function withTag(moment: Moment, tagId: string | null): Moment {
  return tagId ? { ...moment, tagId } : without(moment, 'tagId')
}

export function setMomentTag(m: ClipMarks, index: number, tagId: string | null): ClipMarks {
  return { ...m, moments: m.moments.map((x, i) => (i === index ? withTag(x, tagId) : x)) }
}

function withNote(moment: Moment, note: string): Moment {
  const clean = note.trim().slice(0, NOTE_MAX)
  return clean ? { ...moment, note: clean } : without(moment, 'note')
}

/** Put a note on a moment. An empty one takes it off. */
export function setMomentNote(m: ClipMarks, index: number, note: string): ClipMarks {
  return { ...m, moments: m.moments.map((x, i) => (i === index ? withNote(x, note) : x)) }
}

/** The notes written on moments so far, the ones used most first. */
export function notesOnMoments(clips: Record<string, ClipUser>): string[] {
  const used = new Map<string, { note: string; count: number }>()
  for (const u of Object.values(clips)) {
    for (const { note } of u.marks?.moments ?? []) {
      if (!note) continue
      const id = note.toLowerCase()
      const seen = used.get(id)
      if (seen) seen.count++
      else used.set(id, { note, count: 1 })
    }
  }
  return [...used.values()]
    .sort((a, b) => b.count - a.count || a.note.localeCompare(b.note))
    .map((x) => x.note)
}

/** The earlier notes to offer for what is typed, those that start with it first. */
export function matchingNotes(notes: string[], typed: string, max = 6): string[] {
  const q = typed.trim().toLowerCase()
  const found = notes.filter((n) => n.toLowerCase().includes(q) && n.toLowerCase() !== q)
  const starts = found.filter((n) => n.toLowerCase().startsWith(q))
  return [...starts, ...found.filter((n) => !starts.includes(n))].slice(0, max)
}

function usedTags(m: ClipMarks): Set<string> {
  return new Set(m.moments.flatMap((x) => (x.tagId ? [x.tagId] : [])))
}

function withOnly(m: ClipMarks, only: string[]): ClipMarks {
  return only.length > 0 ? { ...m, momentOnlyTags: only } : without(m, 'momentOnlyTags')
}

/**
 * Give a clip new marks and let its tags follow: a tag on a moment goes on the clip too, and a tag
 * that was only there for its moments leaves with the last one. Tags added by hand stay.
 */
export function applyMarks(u: ClipUser, marks: ClipMarks): ClipUser {
  const used = usedTags(marks)
  const only = new Set(u.marks?.momentOnlyTags ?? [])
  let tags = [...u.tags]
  for (const id of used) {
    if (tags.includes(id)) continue
    tags.push(id)
    only.add(id)
  }
  for (const id of only) {
    if (used.has(id)) continue
    only.delete(id)
    tags = tags.filter((t) => t !== id)
  }
  const next = withOnly(marks, [...only])
  const out: ClipUser = { ...u, tags, marks: next }
  if (!hasMarks(next)) delete out.marks
  return out
}

/**
 * Tags that are added by hand stay when their moments go. A tag that is taken off the clip by hand
 * also comes off its moments. The moments themselves stay.
 */
export function marksAfterTagChange(
  m: ClipMarks,
  added: readonly string[],
  removed: readonly string[]
): ClipMarks {
  const gone = new Set(removed)
  const byHand = new Set([...added, ...removed])
  const moments = m.moments.map((x) => (x.tagId && gone.has(x.tagId) ? withTag(x, null) : x))
  return withOnly(
    { ...m, moments },
    (m.momentOnlyTags ?? []).filter((id) => !byHand.has(id))
  )
}

/**
 * A clip after tags were merged into `target`, or deleted when there is no target. Moments move to
 * the tag that stays, or are left without a tag. Gives back the same clip when nothing changes.
 */
export function mergeClipTags(
  u: ClipUser,
  sources: ReadonlySet<string>,
  target: string | null
): ClipUser {
  const onMoment = u.marks?.moments.some((x) => x.tagId && sources.has(x.tagId))
  if (!onMoment && !u.tags.some((t) => sources.has(t))) return u
  const involved = u.tags.filter((t) => sources.has(t) || t === target)
  const tags = u.tags.filter((t) => !sources.has(t))
  if (target && involved.length > 0 && !tags.includes(target)) tags.push(target)
  if (!u.marks) return { ...u, tags }
  const only = u.marks.momentOnlyTags ?? []
  const kept = only.filter((id) => !sources.has(id) && id !== target)
  // The tag that stays was added by hand when any of the tags that become it was.
  if (target && involved.length > 0 && involved.every((id) => only.includes(id))) kept.push(target)
  const moments = u.marks.moments.map((x) =>
    x.tagId && sources.has(x.tagId) ? withTag(x, target) : x
  )
  return { ...u, tags, marks: withOnly({ ...u.marks, moments }, kept) }
}

const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0

/** Marks as read from disk, with everything that makes no sense left out. */
export function sanitizeMarks(raw: unknown, clipTags: readonly string[]): ClipMarks | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const startMs = isTime(r.startMs) ? Math.round(r.startMs) : undefined
  let endMs = isTime(r.endMs) ? Math.round(r.endMs) : undefined
  if (endMs !== undefined && startMs !== undefined && endMs <= startMs) endMs = undefined
  const tags = new Set(clipTags)
  let goal = false
  const moments: Moment[] = []
  for (const item of Array.isArray(r.moments) ? r.moments : []) {
    const x = (item ?? {}) as Record<string, unknown>
    if ((x.type !== 'goal' && x.type !== 'highlight') || !isTime(x.ms)) continue
    if (x.type === 'goal') {
      if (goal) continue
      goal = true
    }
    // A moment can only have a tag that is on the clip.
    const tagId = typeof x.tagId === 'string' && tags.has(x.tagId) ? x.tagId : null
    const moment = withTag({ type: x.type, ms: Math.round(x.ms) }, tagId)
    moments.push(withNote(moment, typeof x.note === 'string' ? x.note : ''))
  }
  const marks: ClipMarks = {
    ...(startMs !== undefined ? { startMs } : {}),
    ...(endMs !== undefined ? { endMs } : {}),
    moments: sorted(moments)
  }
  const used = usedTags(marks)
  const only = Array.isArray(r.momentOnlyTags)
    ? [...new Set(r.momentOnlyTags.filter((id): id is string => used.has(id as string)))]
    : []
  return hasMarks(marks) ? withOnly(marks, only) : undefined
}

/** Clean the marks of every clip. Gives back the same object when there are none. */
export function sanitizeClipMarks(clips: Record<string, ClipUser>): Record<string, ClipUser> {
  let next: Record<string, ClipUser> | null = null
  for (const [key, u] of Object.entries(clips)) {
    if (u?.marks === undefined) continue
    next ??= { ...clips }
    const marks = sanitizeMarks(u.marks, Array.isArray(u.tags) ? u.tags : [])
    next[key] = marks ? { ...u, marks } : without(u, 'marks')
  }
  return next ?? clips
}

/** How many moments of a clip have each tag. */
export function momentCounts(m: ClipMarks | undefined): Map<string, number> {
  const counts = new Map<string, number>()
  for (const x of m?.moments ?? []) {
    if (x.tagId) counts.set(x.tagId, (counts.get(x.tagId) ?? 0) + 1)
  }
  return counts
}

/** A tag name with the number of moments that have it, from two on: "Flip reset ×5". */
export function countedTag(name: string, count: number | undefined): string {
  return count && count > 1 ? `${name} ×${count}` : name
}

/** Every tag that is on a moment somewhere. */
export function tagsOnMoments(clips: Record<string, ClipUser>): Set<string> {
  const out = new Set<string>()
  for (const u of Object.values(clips)) {
    for (const x of u.marks?.moments ?? []) if (x.tagId) out.add(x.tagId)
  }
  return out
}

/** The next mark after (1) or before (-1) this time, or null when there is none that way. */
export function stepToMark(
  m: ClipMarks | undefined,
  nowMs: number,
  dir: 1 | -1,
  slackMs: number
): number | null {
  if (!m) return null
  const times = [m.startMs, m.endMs, ...m.moments.map((x) => x.ms)]
    .filter((t): t is number => t !== undefined)
    .sort((a, b) => a - b)
  if (dir === 1) return times.find((t) => t > nowMs + slackMs) ?? null
  return times.reverse().find((t) => t < nowMs - slackMs) ?? null
}

/**
 * The part of a clip that has to be in the montage. With only a begin it runs to the end of the
 * clip, with only an end it starts at the beginning. Null without both.
 */
export function markedPart(
  m: ClipMarks | undefined,
  durationMs: number | undefined
): { startMs: number; endMs: number | undefined } | null {
  if (!m || (m.startMs === undefined && m.endMs === undefined)) return null
  return { startMs: m.startMs ?? 0, endMs: m.endMs ?? durationMs }
}

/** A part of a video in seconds that playing stays in. */
export interface PlayPart {
  from: number
  to: number
}

/** The marked part of a video of this length, or null without marks or before the length is known. */
export function playPart(m: ClipMarks | undefined, videoSeconds: number): PlayPart | null {
  if (!(videoSeconds > 0)) return null
  const part = markedPart(m, videoSeconds * 1000)
  return part ? { from: part.startMs / 1000, to: (part.endMs ?? 0) / 1000 } : null
}

/** A time to jump to, kept inside the video, and inside the part when there is one. */
export function withinPart(part: PlayPart | null, videoSeconds: number, seconds: number): number {
  return Math.max(part?.from ?? 0, Math.min(part?.to ?? videoSeconds, seconds))
}

/** How long that part is, or null when there is none or the length of the clip is not known yet. */
export function partLength(
  m: ClipMarks | undefined,
  durationMs: number | undefined
): number | null {
  const part = markedPart(m, durationMs)
  return part?.endMs === undefined ? null : Math.max(0, part.endMs - part.startMs)
}

export interface PartTotals {
  /** For every clip that has a part: all parts added up to and including that clip. */
  upTo: Map<string, number>
  totalMs: number
  /** Clips that do not count, because they have no begin or end. */
  without: number
}

export function partTotals(
  keys: readonly string[],
  lengthOf: (key: string) => number | null
): PartTotals {
  const upTo = new Map<string, number>()
  let totalMs = 0
  let missing = 0
  for (const key of keys) {
    const length = lengthOf(key)
    if (length === null) {
      missing++
      continue
    }
    totalMs += length
    upTo.set(key, totalMs)
  }
  return { upTo, totalMs, without: missing }
}

/**
 * The first clip without any marks. With `after`, the first one that comes after that clip, going
 * round to the start. Null when every other clip has marks.
 */
export function nextUnmarked(
  keys: readonly string[],
  isMarked: (key: string) => boolean,
  after: string | null
): string | null {
  const at = after ? keys.indexOf(after) : -1
  const round = [...keys.slice(at + 1), ...keys.slice(0, Math.max(0, at))]
  return round.find((k) => !isMarked(k)) ?? null
}
