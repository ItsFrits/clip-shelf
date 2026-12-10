import { useEffect } from 'react'
import {
  ACTIONS,
  type ActionScope,
  chordFromEvent,
  effectiveKeymap,
  type Keymap
} from '@shared/keymap'
import { presetForKey } from '@shared/presets'
import { useApp } from './store'

type Handler = () => void

/** Actions that only exist while the player is open. The player registers them. */
const playerHandlers = new Map<string, Handler>()

export function registerPlayerAction(id: string, fn: Handler): () => void {
  playerHandlers.set(id, fn)
  return () => {
    if (playerHandlers.get(id) === fn) playerHandlers.delete(id)
  }
}

/** Rank actions that go on while the key is held down. */
const RANK_REPEATS = new Set([
  'rankLeftBack',
  'rankLeftForward',
  'rankRightBack',
  'rankRightForward'
])

/** Set while rank mode is open. It gets the id of the action that was pressed. */
let rankHandler: ((id: string) => void) | null = null

export function registerRankMode(fn: (id: string) => void): () => void {
  rankHandler = fn
  return () => {
    if (rankHandler === fn) rankHandler = null
  }
}

/** The action of rank mode that a chord stands for: its own, or the app wide undo and back. */
function rankAction(map: Keymap, chord: string): string | null {
  const found = ACTIONS.find(
    (a) =>
      (a.scope === 'rank' || a.id === 'undo' || a.id === 'back') &&
      (map[a.id] ?? []).includes(chord)
  )
  return found?.id ?? null
}

function focusSearch(): void {
  const el = document.getElementById('search-input') as HTMLInputElement | null
  el?.focus()
  el?.select()
}

/**
 * Put the open clip, or the selected clips, in the active project. When they are all in it already,
 * take them out again.
 */
function toggleInActiveProject(): void {
  const s = useApp.getState()
  const keys = s.view === 'player' ? (s.playerKey ? [s.playerKey] : []) : [...s.selected]
  const project = s.user.projects.find((p) => p.id === s.user.settings.activeProjectId)
  if (!project) {
    s.toast('There is no active project yet. Pick one on the Projects page.', {
      actionLabel: 'Open Projects',
      action: () => useApp.getState().openProjects()
    })
  } else if (keys.length === 0) {
    s.toast('Select one or more clips first.')
  } else if (keys.every((k) => project.clipKeys.includes(k))) {
    s.removeFromProject(project.id, keys)
  } else {
    s.addToProject(project.id, keys)
  }
}

/** Run an action by id. Returns true if something handled it. */
export function runAction(id: string): boolean {
  const s = useApp.getState()
  switch (id) {
    case 'search':
      if (s.view !== 'library') s.setView('library')
      setTimeout(focusSearch, 0)
      return true
    case 'undo':
      s.undoLast()
      return true
    case 'redo':
      s.redoLast()
      return true
    case 'random':
      s.randomClip()
      return true
    case 'back':
      if (s.view === 'player') s.closePlayer()
      else if (s.view === 'settings' || s.view === 'projects') s.setView('library')
      else if (s.selected.size > 0) s.clearSelection()
      else if (s.projectId) s.leaveProject()
      else return false
      return true
    case 'navBack':
      s.navBack()
      return true
    case 'navForward':
      s.navForward()
      return true
    case 'addToProject':
      if (s.view !== 'library' && s.view !== 'player') return false
      toggleInActiveProject()
      return true
    case 'openSettings':
      if (s.view === 'settings') s.setView('library')
      else s.openSettings()
      return true
    case 'presetAll':
      if (s.projectId) return false
      s.applyPreset(null)
      return true
    case 'selectAll':
      s.selectAll()
      return true
    case 'deleteClips':
      if (s.selected.size > 0) void s.trashKeys([...s.selected])
      return true
    default: {
      const handler = playerHandlers.get(id)
      if (!handler) return false
      handler()
      return true
    }
  }
}

/** Whether keys pressed on this element go into text, not into the app. */
export function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type
    return !['checkbox', 'radio', 'range', 'button'].includes(type)
  }
  return el.isContentEditable
}

/**
 * Whether Enter already means something here: it presses what you tabbed to, and an open menu or
 * popup gets it. Something you clicked with the mouse does not count.
 */
function enterIsTaken(target: EventTarget | null, tabbedTo: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (el === tabbedTo && el?.matches?.('button, a[href], input, summary, [tabindex]')) return true
  return document.querySelector('[role="dialog"], [role="listbox"]') !== null
}

/** One keyboard listener for the whole app. Bindings come from the user's keymap. */
export function useHotkeys(): void {
  useEffect(() => {
    // What got the focus from the keyboard. It has to be noted at that moment: once a key is
    // pressed, the browser says the same about a button that was clicked with the mouse.
    let tabbedTo: EventTarget | null = null
    const onFocus = (e: FocusEvent): void => {
      tabbedTo = (e.target as Element).matches?.(':focus-visible') ? e.target : null
    }
    const onKey = (e: KeyboardEvent): void => {
      const s = useApp.getState()
      if (s.capturingKey || s.confirm) return
      const chord = chordFromEvent(e)
      if (!chord) return
      const typing = isTyping(e.target)
      // Read from the chord, so a symbol typed with AltGr counts as typing.
      const hasMod = /^(Ctrl|Alt)\+./.test(chord)
      if (typing && !hasMod && chord !== 'Escape') return
      // In a text field these jump from word to word.
      if (typing && /^Ctrl\+(Shift\+)?Arrow/.test(chord)) return
      const map = effectiveKeymap(s.user.settings.keymap)
      if (rankHandler) {
        const id = rankAction(map, chord)
        if (!id) return
        e.preventDefault()
        // Holding a key down must not answer the next questions too, but it may go on seeking.
        if (!e.repeat || RANK_REPEATS.has(id)) rankHandler(id)
        return
      }
      if (chord === 'Enter' && enterIsTaken(e.target, tabbedTo)) return
      const scopes: ActionScope[] = ['global', s.view === 'player' ? 'player' : 'library']
      for (const a of ACTIONS) {
        if (!scopes.includes(a.scope) || !(map[a.id] ?? []).includes(chord)) continue
        // Let the text field keep its own undo and select-all.
        if (typing && (a.id === 'undo' || a.id === 'redo' || a.id === 'selectAll')) return
        if ((s.view === 'settings' || s.view === 'projects') && a.scope !== 'global') continue
        if (runAction(a.id)) {
          e.preventDefault()
          const active = document.activeElement
          if (active instanceof HTMLButtonElement) active.blur()
          if (typing && chord === 'Escape' && active instanceof HTMLElement) active.blur()
          return
        }
      }
      // The keys of the presets work in the library.
      if (s.view === 'library' && !s.projectId) {
        const preset = presetForKey(s.user.settings.presets ?? [], chord)
        if (preset) {
          e.preventDefault()
          s.applyPreset(preset.id)
        }
      }
    }
    // The side buttons of the mouse: button 3 is back, button 4 is forward. On Windows the main
    // process reports the same buttons too, so a press that arrives twice counts once.
    let lastNav = 0
    const go = (dir: 1 | -1): void => {
      const now = Date.now()
      if (now - lastNav < 200) return
      lastNav = now
      const s = useApp.getState()
      if (s.confirm || s.capturingKey) return
      // In rank mode the back button closes it, and the forward button does nothing.
      if (rankHandler) {
        if (dir === -1) rankHandler('back')
      } else if (dir === -1) s.navBack()
      else s.navForward()
    }
    const onMouseDown = (e: MouseEvent): void => {
      if (e.button === 3 || e.button === 4) e.preventDefault()
    }
    const onMouseUp = (e: MouseEvent): void => {
      if (e.button !== 3 && e.button !== 4) return
      e.preventDefault()
      go(e.button === 3 ? -1 : 1)
    }
    const offNav = window.api.on('nav:step', go)
    window.addEventListener('focusin', onFocus)
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onMouseDown)
    window.addEventListener('mouseup', onMouseUp)
    return () => {
      offNav()
      window.removeEventListener('focusin', onFocus)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [])
}
