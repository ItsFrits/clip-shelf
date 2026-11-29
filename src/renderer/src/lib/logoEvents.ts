// Moments in the app that the logo reacts to. Nobody listening (no logo on screen) is fine.

const listeners = new Set<() => void>()

export function onPublished(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function announcePublished(): void {
  listeners.forEach((listener) => listener())
}
