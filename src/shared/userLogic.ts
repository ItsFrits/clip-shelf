import { applyMarks, hasMarks, marksAfterTagChange } from './marks'
import type { ClipBulkPatch, ClipUser, Settings, Tag, TagSort, TrackLevel } from './types'

export const EMPTY_CLIP_USER: ClipUser = {
  tags: [],
  rating: 0,
  watched: false,
  used: false,
  note: '',
  ignoredHints: []
}

export const DEFAULT_SETTINGS: Settings = {
  editorName: '',
  dragIncludeAudio: true,
  autoplayNext: false,
  loop: true,
  showKeyHints: true,
  tagSort: 'count',
  statusTagsFirst: false,
  capitalizeTags: true,
  settingsView: 'window',
  rememberSettingsTab: true,
  animations: 'system',
  animationSpeed: 'normal',
  savedFilters: null,
  presets: null,
  activePresetId: null,
  activeProjectId: null,
  onlyPart: false,
  lastMomentTagId: null,
  publishActivatesNew: false,
  rankUseRatings: true,
  rankOnlyPart: true,
  rankMeter: 'thumbnails',
  rankMeterSize: 'medium',
  mergeTagsInPresets: 'ask',
  lastSeenVersion: '',
  masterVolume: 1,
  masterMuted: false,
  trackNames: 'names',
  trackVolumes: {},
  trackProfiles: {},
  keymap: {},
  ignorePatterns: ['.sfk', 'thumb_cache', '*.tmp', '*.part'],
  autoBackup: true,
  thumbSize: 3,
  group: 'day',
  groupByValue: true,
  sortRules: [{ field: 'date', dir: 'desc' }],
  randomSeed: 1
}

export function isDefaultClipUser(u: ClipUser): boolean {
  return (
    u.tags.length === 0 &&
    u.rating === 0 &&
    !u.watched &&
    !u.used &&
    !u.usedManual &&
    u.note === '' &&
    u.ignoredHints.length === 0 &&
    !hasMarks(u.marks)
  )
}

export function applyPatch(u: ClipUser, p: ClipBulkPatch): ClipUser {
  let next: ClipUser = { ...u, tags: [...u.tags], ignoredHints: [...u.ignoredHints] }
  if (p.set) next = { ...next, ...p.set }
  if (p.removeTags?.length) next.tags = next.tags.filter((t) => !p.removeTags!.includes(t))
  if (p.addTags?.length) {
    let at =
      p.addTagsAt === undefined
        ? next.tags.length
        : Math.min(Math.max(Math.trunc(p.addTagsAt) || 0, 0), next.tags.length)
    for (const t of p.addTags) {
      if (next.tags.includes(t)) continue
      next.tags.splice(at, 0, t)
      at++
    }
  }
  if (next.marks && (p.addTags?.length || p.removeTags?.length))
    next.marks = marksAfterTagChange(next.marks, p.addTags ?? [], p.removeTags ?? [])
  if (p.marks) next = applyMarks(next, p.marks)
  // Undo can set the marks back to none.
  if (next.marks === undefined) delete next.marks
  // Tagging, marking, rating or writing a note means you have seen the clip. An explicit watched
  // value wins.
  if (!next.watched && p.set?.watched === undefined) {
    const addedTag = next.tags.length > u.tags.length
    const rated = next.rating > 0 && next.rating !== u.rating
    const noted = next.note.trim() !== '' && next.note !== u.note
    const marked = !!p.marks && hasMarks(next.marks)
    if (addedTag || rated || noted || marked) next.watched = true
  }
  return next
}

/** The tags a patch puts on a clip, by hand or through a moment. */
export function tagsPutOn(before: ClipUser, after: ClipUser, p: ClipBulkPatch): string[] {
  const byMoment = p.marks ? after.tags.filter((t) => !before.tags.includes(t)) : []
  return [...(p.addTags ?? []), ...byMoment]
}

export type ClipStatus = 'new' | 'watched' | 'tagged' | 'used'

/** The single status shown on a clip card. */
export function clipStatus(u: ClipUser): ClipStatus {
  if (u.used) return 'used'
  if (u.tags.length > 0) return 'tagged'
  if (u.watched) return 'watched'
  return 'new'
}

/**
 * After an update, point to the release notes once. A brand new install (nothing in the library yet)
 * only records the version and shows nothing.
 */
export function whatsNewNotice(
  lastSeen: string,
  current: string,
  hadData: boolean
): { remember: boolean; notify: boolean } {
  if (!current || lastSeen === current) return { remember: false, notify: false }
  return { remember: true, notify: lastSeen !== '' || hadData }
}

/** The folder a file is in (works for both Windows and other paths). */
export function parentDir(path: string): string {
  return path.replace(/[\\/][^\\/]*$/, '')
}

/**
 * Clips in the same folder with the same audio tracks share their volume and mute settings.
 * The key is the folder plus the track labels in order.
 */
export function trackProfileKey(folder: string, labels: string[]): string {
  return `${folder.replace(/\\/g, '/').toLowerCase()}|${labels.join('/')}`
}

/** The volume and mute of each track of a clip, as remembered for its folder and tracks. */
export function trackLevels(
  settings: Pick<Settings, 'trackProfiles' | 'trackVolumes'>,
  filePath: string,
  labels: string[]
): TrackLevel[] {
  const profile = settings.trackProfiles[trackProfileKey(parentDir(filePath), labels)] ?? {}
  return labels.map((label) => ({
    volume: profile[label]?.volume ?? settings.trackVolumes[label] ?? 1,
    muted: profile[label]?.muted ?? false
  }))
}

/**
 * The tags to offer for a clip, based on the tags it already has. The tag added last comes first.
 * Tags the clip already has are never offered, and each tag is offered once.
 */
export function suggestedTags(clipTagIds: string[], tags: Tag[]): Tag[] {
  const byId = new Map(tags.map((t) => [t.id, t]))
  const have = new Set(clipTagIds)
  const seen = new Set<string>()
  const out: Tag[] = []
  for (let i = clipTagIds.length - 1; i >= 0; i--) {
    for (const id of byId.get(clipTagIds[i])?.suggests ?? []) {
      const tag = byId.get(id)
      if (!tag || have.has(id) || seen.has(id)) continue
      seen.add(id)
      out.push(tag)
    }
  }
  return out
}

/** Remove or replace tag ids in every suggestion list, for example after a tag is merged or deleted. */
export function cleanSuggestions(
  tags: Tag[],
  removed: Set<string>,
  replacement: string | null
): Tag[] {
  return tags.map((t) => {
    if (!t.suggests?.length) return t
    const next: string[] = []
    for (const id of t.suggests) {
      const mapped = removed.has(id) ? replacement : id
      if (mapped && mapped !== t.id && !next.includes(mapped)) next.push(mapped)
    }
    if (next.length === t.suggests.length && next.every((id, i) => id === t.suggests![i])) return t
    const { suggests: _old, ...rest } = t
    return next.length > 0 ? { ...rest, suggests: next } : rest
  })
}

/**
 * A sorted copy of the tags. "name" is A-Z, "count" puts the tags on the most clips first and
 * "recent" the tags that were put on a clip most recently (tags never used since then come last).
 * Ties always fall back to A-Z.
 */
export function sortTags<T extends Tag>(
  tags: T[],
  counts: Map<string, number>,
  mode: TagSort
): T[] {
  const byName = (a: T, b: T): number => a.name.localeCompare(b.name)
  const key =
    mode === 'count'
      ? (t: T): number => counts.get(t.id) ?? 0
      : mode === 'recent'
        ? (t: T): number => t.usedAt ?? 0
        : null
  return [...tags].sort((a, b) => (key ? key(b) - key(a) : 0) || byName(a, b))
}

/**
 * How many clips carry each tag. Only clips that are in the library count: the tags of a deleted or
 * missing clip are kept, but the clip is not there to be found.
 */
export function tagCounts(
  clips: Record<string, ClipUser>,
  inLibrary: (key: string) => boolean
): Map<string, number> {
  const counts = new Map<string, number>()
  for (const [key, u] of Object.entries(clips)) {
    if (!inLibrary(key)) continue
    for (const id of u.tags) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return counts
}

/**
 * A new tag name with a capital first letter. A first word that already has a capital somewhere, like
 * "iOS" or "xD", is written that way on purpose and stays.
 */
export function capitalizeTagName(name: string): string {
  const [first = ''] = name.split(/\s/, 1)
  if (/\p{Lu}/u.test(first)) return name
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/** The option above (-1) or below (1) in a list of suggestions, going round at both ends. */
export function stepOption(index: number, dir: 1 | -1, count: number): number {
  return count > 0 ? (index + dir + count) % count : 0
}

/** The tags in `first` go to the top. Both groups keep the order they had. */
export function tagsFirst<T extends Tag>(tags: T[], first: ReadonlySet<string>): T[] {
  if (first.size === 0) return tags
  return [...tags.filter((t) => first.has(t.id)), ...tags.filter((t) => !first.has(t.id))]
}

/** Note that these tags were just put on a clip. Returns the same array when nothing changes. */
export function markTagsUsed(tags: Tag[], ids: string[] | undefined, now: number): Tag[] {
  if (!ids?.length) return tags
  const used = new Set(ids)
  return tags.map((t) => (used.has(t.id) ? { ...t, usedAt: now } : t))
}
