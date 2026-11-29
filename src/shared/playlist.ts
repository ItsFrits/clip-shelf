// The list of clips the player walks through. It is set when the player opens, so clips that left the
// library since then have to be skipped.

type Has = (key: string) => boolean

/** The clips of the list that are still in the library. */
export function presentClips(list: string[], has: Has): string[] {
  return list.filter(has)
}

/** The nearest clip before (-1) or after (1) the current one that is still there. */
export function neighbourClip(
  list: string[],
  current: string,
  dir: 1 | -1,
  has: Has
): string | null {
  const at = list.indexOf(current)
  if (at < 0) return null
  for (let i = at + dir; i >= 0 && i < list.length; i += dir) {
    if (has(list[i])) return list[i]
  }
  return null
}

/** What to show after the current clip is removed: the next one, else the previous one. */
export function clipAfterRemoval(list: string[], current: string, has: Has): string | null {
  return neighbourClip(list, current, 1, has) ?? neighbourClip(list, current, -1, has)
}
