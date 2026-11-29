// In a folder with thousands of files, Explorer selects the file but often does not scroll to it:
// its list is still filling when the selection is made. Asking again once it is there scrolls to it.

/** When to ask again, in ms after the first time. The later one is for a slow disk. */
export const REVEAL_AGAIN_MS = [600, 2000]

/**
 * A "show in folder" that can ask more than once. A new request drops what is still waiting for the
 * previous one.
 */
export function makeReveal(
  show: (path: string) => void,
  exists: (path: string) => boolean,
  repeat: boolean
): (path: string) => void {
  let timers: ReturnType<typeof setTimeout>[] = []
  return (path) => {
    timers.forEach(clearTimeout)
    show(path)
    timers = repeat
      ? REVEAL_AGAIN_MS.map((ms) =>
          setTimeout(() => {
            if (exists(path)) show(path)
          }, ms)
        )
      : []
  }
}
