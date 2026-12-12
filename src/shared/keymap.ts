// Every keyboard action in the app. Users can rebind all of them in Settings.

/** Rank mode takes over the keyboard: only its own actions work, plus `undo` and `back`. */
export type ActionScope = 'global' | 'library' | 'player' | 'rank'

export interface ActionDef {
  id: string
  label: string
  scope: ActionScope
  defaults: string[]
}

export const ACTIONS: ActionDef[] = [
  { id: 'search', label: 'Focus search', scope: 'global', defaults: ['Ctrl+K'] },
  { id: 'undo', label: 'Undo', scope: 'global', defaults: ['Ctrl+Z'] },
  { id: 'redo', label: 'Redo', scope: 'global', defaults: ['Ctrl+Y', 'Ctrl+Shift+Z'] },
  { id: 'back', label: 'Back / clear selection', scope: 'global', defaults: ['Escape'] },
  { id: 'random', label: 'Random clip', scope: 'global', defaults: ['R'] },
  {
    id: 'openSettings',
    label: 'Open Settings (press again to close)',
    scope: 'global',
    defaults: ['Ctrl+,']
  },

  {
    id: 'addToProject',
    label: 'Add to or take out of the active project (the open clip, or the selected clips)',
    scope: 'global',
    defaults: ['P']
  },

  {
    id: 'navBack',
    label: 'Go back (also the back button of the mouse)',
    scope: 'global',
    defaults: ['Alt+ArrowLeft']
  },
  {
    id: 'navForward',
    label: 'Go forward (also the forward button of the mouse)',
    scope: 'global',
    defaults: ['Alt+ArrowRight']
  },
  { id: 'presetAll', label: 'Show all clips (no filters)', scope: 'library', defaults: [] },
  { id: 'selectAll', label: 'Select all visible clips', scope: 'library', defaults: ['Ctrl+A'] },
  {
    id: 'deleteClips',
    label: 'Move selected clips to recycle bin',
    scope: 'library',
    defaults: ['Delete']
  },

  {
    id: 'playStop',
    label: 'Play / stop (stopping goes back to where it started)',
    scope: 'player',
    defaults: ['Space']
  },
  {
    id: 'playPause',
    label: 'Play / pause (pausing stays where it is)',
    scope: 'player',
    defaults: ['Enter']
  },
  { id: 'frameBack', label: 'Previous frame', scope: 'player', defaults: ['ArrowLeft'] },
  { id: 'frameForward', label: 'Next frame', scope: 'player', defaults: ['ArrowRight'] },
  { id: 'seekBack', label: '5 seconds back', scope: 'player', defaults: ['Shift+ArrowLeft'] },
  {
    id: 'seekForward',
    label: '5 seconds forward',
    scope: 'player',
    defaults: ['Shift+ArrowRight']
  },
  { id: 'markStart', label: 'Mark the begin', scope: 'player', defaults: ['['] },
  { id: 'markEnd', label: 'Mark the end', scope: 'player', defaults: [']'] },
  { id: 'markGoal', label: 'Mark the goal', scope: 'player', defaults: ['G'] },
  { id: 'markHighlight', label: 'Mark a highlight', scope: 'player', defaults: ['H'] },
  {
    id: 'markHighlightAgain',
    label: 'Mark a highlight with the same tag as the last one',
    scope: 'player',
    defaults: ['Shift+H']
  },
  { id: 'prevMark', label: 'Previous mark', scope: 'player', defaults: ['Ctrl+ArrowLeft'] },
  { id: 'nextMark', label: 'Next mark', scope: 'player', defaults: ['Ctrl+ArrowRight'] },
  {
    id: 'toggleOnlyPart',
    label: 'Only play the marked part',
    scope: 'player',
    defaults: ['Shift+O']
  },
  {
    id: 'nextUnmarked',
    label: 'Next clip without marks (while marking a project)',
    scope: 'player',
    defaults: []
  },
  { id: 'speedDown', label: 'Slower', scope: 'player', defaults: ['J'] },
  { id: 'speedUp', label: 'Faster', scope: 'player', defaults: ['L'] },
  { id: 'prevClip', label: 'Previous clip', scope: 'player', defaults: ['PageUp'] },
  { id: 'nextClip', label: 'Next clip', scope: 'player', defaults: ['PageDown'] },
  { id: 'rate1', label: 'Rate 1 star', scope: 'player', defaults: ['1'] },
  { id: 'rate2', label: 'Rate 2 stars', scope: 'player', defaults: ['2'] },
  { id: 'rate3', label: 'Rate 3 stars', scope: 'player', defaults: ['3'] },
  { id: 'rate4', label: 'Rate 4 stars', scope: 'player', defaults: ['4'] },
  { id: 'rate5', label: 'Rate 5 stars', scope: 'player', defaults: ['5'] },
  { id: 'focusTag', label: 'Add a tag', scope: 'player', defaults: ['T'] },
  { id: 'focusNote', label: 'Edit the note', scope: 'player', defaults: ['N'] },
  { id: 'toggleWatched', label: 'Mark as watched / not watched', scope: 'player', defaults: ['W'] },
  { id: 'muteMaster', label: 'Mute / unmute everything', scope: 'player', defaults: ['M'] },
  { id: 'toggleLoop', label: 'Toggle loop', scope: 'player', defaults: ['O'] },
  {
    id: 'deleteClip',
    label: 'Move the open clip to recycle bin',
    scope: 'player',
    defaults: ['Delete']
  },

  { id: 'rankLeft', label: 'Left clip is better', scope: 'rank', defaults: ['ArrowLeft'] },
  { id: 'rankRight', label: 'Right clip is better', scope: 'rank', defaults: ['ArrowRight'] },
  { id: 'rankEqual', label: 'Both are equal', scope: 'rank', defaults: ['ArrowDown'] },
  { id: 'rankSkip', label: 'Skip this clip', scope: 'rank', defaults: ['ArrowUp'] },
  {
    id: 'rankNotSure',
    label: 'Not sure: compare with a neighbour of this clip',
    scope: 'rank',
    defaults: ['N']
  },
  { id: 'rankLeftBack', label: 'Left video: 5 seconds back', scope: 'rank', defaults: ['Q'] },
  { id: 'rankLeftPlay', label: 'Left video: play or pause', scope: 'rank', defaults: ['W'] },
  { id: 'rankLeftForward', label: 'Left video: 5 seconds forward', scope: 'rank', defaults: ['E'] },
  { id: 'rankRightBack', label: 'Right video: 5 seconds back', scope: 'rank', defaults: ['A'] },
  { id: 'rankRightPlay', label: 'Right video: play or pause', scope: 'rank', defaults: ['S'] },
  {
    id: 'rankRightForward',
    label: 'Right video: 5 seconds forward',
    scope: 'rank',
    defaults: ['D']
  },
  { id: 'rankMute', label: 'Sound off / on', scope: 'rank', defaults: ['M'] }
]

export type Keymap = Record<string, string[]>

export function effectiveKeymap(overrides: Keymap): Keymap {
  const map: Keymap = {}
  for (const a of ACTIONS) map[a.id] = overrides[a.id] ?? a.defaults
  return map
}

const KEY_ALIASES: Record<string, string> = {
  ' ': 'Space',
  Esc: 'Escape',
  Del: 'Delete'
}

/** Turn a keyboard event into a chord string such as "Ctrl+Shift+K". Returns null for a lone modifier. */
export function chordFromEvent(e: {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  shiftKey: boolean
  getModifierState?: (key: string) => boolean
}): string | null {
  if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph'].includes(e.key)) return null
  let key = KEY_ALIASES[e.key] ?? e.key
  if (key.length === 1) key = key.toUpperCase()
  // On many keyboards AltGr is needed to type a symbol such as [ or ]. Windows reports it as Ctrl
  // and Alt, but the symbol is all that was meant.
  const altGr = key.length === 1 && !/[\p{L}\p{N}]/u.test(key) && !!e.getModifierState?.('AltGraph')
  const parts: string[] = []
  if ((e.ctrlKey || e.metaKey) && !altGr) parts.push('Ctrl')
  if (e.altKey && !altGr) parts.push('Alt')
  // Shift is part of the character for symbols, so only keep it for letters, digits and named keys.
  if (e.shiftKey && (key.length > 1 || /[A-Z0-9]/.test(key))) parts.push('Shift')
  parts.push(key)
  return parts.join('+')
}

/** Find which action (if any) already uses this chord within a scope that can clash. */
export function findConflict(keymap: Keymap, chord: string, actionId: string): string | null {
  const me = ACTIONS.find((a) => a.id === actionId)
  if (!me) return null
  for (const a of ACTIONS) {
    if (a.id === actionId) continue
    const clash = a.scope === me.scope || a.scope === 'global' || me.scope === 'global'
    if (clash && (keymap[a.id] ?? []).includes(chord)) return a.id
  }
  return null
}

export function formatChord(chord: string): string {
  return chord
    .replace('ArrowLeft', '←')
    .replace('ArrowRight', '→')
    .replace('ArrowUp', '↑')
    .replace('ArrowDown', '↓')
    .replace('Escape', 'Esc')
}
