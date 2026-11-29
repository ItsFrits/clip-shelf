// Bars at the bottom of a page (the selection bar, the pick bar of the Order tab) ask the messages to
// move up, so a message never lies over their buttons.

const GAP = 10
const bars = new Set<HTMLElement>()

function place(): void {
  let height = 0
  for (const bar of bars) {
    height = Math.max(height, window.innerHeight - bar.getBoundingClientRect().top + GAP)
  }
  document.documentElement.style.setProperty('--toast-bottom', `${Math.ceil(height)}px`)
}

/** A ref for a bar at the bottom of a page. */
export function bottomBarRef(el: HTMLElement | null): void | (() => void) {
  if (!el) return
  bars.add(el)
  // The bar can wrap to more lines, and the area it sits in can change height.
  const observer = new ResizeObserver(place)
  observer.observe(el)
  if (el.parentElement) observer.observe(el.parentElement)
  window.addEventListener('resize', place)
  place()
  return () => {
    observer.disconnect()
    bars.delete(el)
    if (bars.size === 0) window.removeEventListener('resize', place)
    place()
  }
}
