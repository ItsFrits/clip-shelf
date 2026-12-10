import { ChevronsLeft, ChevronsRight, Repeat1, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { effectiveKeymap, formatChord } from '@shared/keymap'
import {
  addHighlight,
  highlightAt,
  type MarkRef,
  moveMark,
  NO_MARKS,
  removeMark,
  setMomentTag,
  stepToMark,
  tagsOnMoments,
  toggleEnd,
  toggleGoal,
  toggleStart
} from '@shared/marks'
import type { ClipMarks, Moment } from '@shared/types'
import { fmtSeconds } from '../lib/format'
import { registerPlayerAction } from '../lib/hotkeys'
import { useApp, useSettings } from '../lib/store'
import { KeyHint } from './KeyHint'
import { TagInput } from './TagInput'

type Kind = 'start' | 'end' | Moment['type']

const KIND_LABEL: Record<Kind, string> = {
  start: 'Begin',
  end: 'End',
  goal: 'Goal',
  highlight: 'Highlight'
}

/** How far the pointer has to move before a press on a mark becomes a drag. */
const DRAG_START = 4

interface Item {
  id: string
  kind: Kind
  ms: number
  ref: MarkRef
  tagId?: string
}

/** Every mark of a clip, in the order they happen. */
function markItems(m: ClipMarks): Item[] {
  const items: Item[] = []
  if (m.startMs !== undefined)
    items.push({ id: 'start', kind: 'start', ms: m.startMs, ref: { kind: 'start' } })
  m.moments.forEach((x, index) =>
    items.push({
      id: `moment-${index}`,
      kind: x.type,
      ms: x.ms,
      ref: { kind: 'moment', index },
      tagId: x.tagId
    })
  )
  if (m.endMs !== undefined)
    items.push({ id: 'end', kind: 'end', ms: m.endMs, ref: { kind: 'end' } })
  return items.sort((a, b) => a.ms - b.ms)
}

const time = (ms: number): string => fmtSeconds(ms / 1000, true)

/** The sign of a kind of mark. Goal and highlight differ in shape, not only in color. */
function Shape({ kind }: { kind: Kind }): React.JSX.Element {
  return <span className={'mk-shape ' + kind} aria-hidden="true" />
}

/**
 * The marks on the seek bar: the marked part, and a tick for the goal and every highlight. Click one
 * to jump to it, or drag it somewhere else. With the keyboard the list under the bar does the same.
 */
export function SeekMarks({
  clipKey,
  durationMs,
  videoRef
}: {
  clipKey: string
  durationMs: number
  videoRef: React.RefObject<HTMLVideoElement | null>
}): React.JSX.Element | null {
  const marks = useApp((s) => s.user.clips[clipKey]?.marks)
  const tagById = useApp((s) => s.tagById)
  const setCapturing = useApp((s) => s.setCapturing)
  const [drag, setDrag] = useState<{ id: string; ms: number } | null>(null)
  const press = useRef<{
    item: Item
    x: number
    ms: number
    moved: boolean
  } | null>(null)
  const stopEscape = useRef<(() => void) | null>(null)

  /** End a drag, keeping the new place or not. */
  const finish = (apply: boolean): void => {
    const p = press.current
    press.current = null
    if (!p) return
    if (!p.moved) {
      if (apply && videoRef.current) videoRef.current.currentTime = p.item.ms / 1000
      return
    }
    stopEscape.current?.()
    setDrag(null)
    const now = useApp.getState().user.clips[clipKey]?.marks
    if (apply && now) {
      useApp
        .getState()
        .patch(
          [clipKey],
          { marks: moveMark(now, p.item.ref, p.ms) },
          `Move ${KIND_LABEL[p.item.kind].toLowerCase()}`
        )
    }
  }

  // Leaving the clip in the middle of a drag lets go of the keyboard again.
  useEffect(() => () => stopEscape.current?.(), [])

  if (!marks || durationMs <= 0) return null

  const percent = (ms: number): number => Math.max(0, Math.min(100, (ms / durationMs) * 100))
  const items = markItems(marks)
  const at = (item: Item): number => (drag?.id === item.id ? drag.ms : item.ms)
  const hasPart = marks.startMs !== undefined || marks.endMs !== undefined
  const from = drag?.id === 'start' ? drag.ms : (marks.startMs ?? 0)
  const to = drag?.id === 'end' ? drag.ms : (marks.endMs ?? durationMs)

  const move = (e: React.PointerEvent<HTMLElement>): void => {
    const p = press.current
    const video = videoRef.current
    const layer = e.currentTarget.parentElement
    if (!p || !video || !layer) return
    e.stopPropagation()
    if (!p.moved) {
      if (Math.abs(e.clientX - p.x) < DRAG_START) return
      p.moved = true
      video.pause()
      // Esc cancels the drag instead of closing the clip.
      setCapturing(true)
      const onKey = (k: KeyboardEvent): void => {
        if (k.key !== 'Escape') return
        k.preventDefault()
        k.stopPropagation()
        finish(false)
      }
      window.addEventListener('keydown', onKey, true)
      stopEscape.current = () => {
        window.removeEventListener('keydown', onKey, true)
        setCapturing(false)
        stopEscape.current = null
      }
    }
    const rect = layer.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    const wanted = Math.round(ratio * durationMs)
    // The begin and end stop before they pass each other.
    const moved = moveMark(marks, p.item.ref, wanted)
    p.ms = p.item.kind === 'start' ? moved.startMs! : p.item.kind === 'end' ? moved.endMs! : wanted
    setDrag({ id: p.item.id, ms: p.ms })
    video.currentTime = p.ms / 1000
  }

  const handlers = (item: Item): React.HTMLAttributes<HTMLSpanElement> => ({
    onPointerDown: (e) => {
      if (e.button !== 0) return
      // Not a click on the bar itself.
      e.stopPropagation()
      e.currentTarget.setPointerCapture(e.pointerId)
      press.current = { item, x: e.clientX, ms: item.ms, moved: false }
    },
    onPointerMove: move,
    onPointerUp: (e) => {
      e.stopPropagation()
      finish(true)
    },
    onPointerCancel: () => finish(false),
    onLostPointerCapture: () => finish(false)
  })

  return (
    <div className="mk-layer" aria-hidden="true">
      {hasPart && (
        <div
          className="mk-part"
          style={{ left: `${percent(from)}%`, width: `${percent(to) - percent(from)}%` }}
        />
      )}
      {items.map((item) => {
        const tag = item.tagId ? tagById.get(item.tagId)?.name : undefined
        const edge = item.kind === 'start' || item.kind === 'end'
        return (
          <span
            key={item.id}
            className={(edge ? 'mk-edge ' : 'mk-tick ') + item.kind}
            style={{ left: `${percent(at(item))}%` }}
            data-tip={[KIND_LABEL[item.kind], tag, time(at(item))].filter(Boolean).join(' · ')}
            {...handlers(item)}
          >
            {!edge && <Shape kind={item.kind} />}
          </span>
        )
      })}
    </div>
  )
}

/** The tag field that is open: for which moment, and what happens when it closes. */
interface Field {
  type: Moment['type']
  ms: number
  /** A highlight that was just placed. */
  isNew: boolean
  /** The video was playing, so it goes on afterwards. */
  resume: boolean
  /** Where the focus goes back to. */
  opener: HTMLElement | null
}

/**
 * The buttons that mark the open clip, the list of its marks and the tag field for a moment. Also
 * takes care of the keys for all of it.
 */
export function PlayerMarks({
  clipKey,
  videoRef
}: {
  clipKey: string
  videoRef: React.RefObject<HTMLVideoElement | null>
}): React.JSX.Element {
  const marks = useApp((s) => s.user.clips[clipKey]?.marks)
  const tagById = useApp((s) => s.tagById)
  const settings = useSettings()
  const updateSettings = useApp((s) => s.updateSettings)
  const keymap = useMemo(() => effectiveKeymap(settings.keymap), [settings.keymap])
  const chord = (id: string): string => formatChord(keymap[id]?.[0] ?? '')
  const lastTag = settings.lastMomentTagId ? tagById.get(settings.lastMomentTagId) : undefined
  const [field, setField] = useState<Field | null>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const highlightRef = useRef<HTMLButtonElement>(null)
  // The place in the list that gets the focus after a mark was removed with the keyboard.
  const focusAt = useRef<number | null>(null)
  const items = marks ? markItems(marks) : []

  const current = (): ClipMarks => useApp.getState().user.clips[clipKey]?.marks ?? NO_MARKS
  const save = (next: ClipMarks, undoLabel?: string): void =>
    useApp.getState().patch([clipKey], { marks: next }, undoLabel)

  /** Where the video is now, or null when it has not loaded yet. */
  const now = (): number | null => {
    const v = videoRef.current
    if (!v || !v.duration) return null
    return Math.round(Math.min(v.currentTime, v.duration) * 1000)
  }

  const mark = (kind: 'start' | 'end' | 'goal'): void => {
    const at = now()
    if (at === null) return
    const before = current()
    const toggle = kind === 'start' ? toggleStart : kind === 'end' ? toggleEnd : toggleGoal
    const next = toggle(before, at)
    const removed =
      kind === 'start'
        ? next.startMs === undefined
        : kind === 'end'
          ? next.endMs === undefined
          : !next.moments.some((m) => m.type === 'goal')
    save(next, `${removed ? 'Remove' : 'Mark'} ${KIND_LABEL[kind].toLowerCase()}`)
  }

  /** Place a highlight, or remove the one on this spot. `again` gives it the tag used last. */
  const highlight = (again: boolean, opener: HTMLElement | null): void => {
    const at = now()
    const video = videoRef.current
    if (at === null || !video) return
    const before = current()
    const here = highlightAt(before, at)
    if (here >= 0) {
      save(removeMark(before, { kind: 'moment', index: here }), 'Remove highlight')
      return
    }
    // Read from the store, a key can come in right after the tag changed.
    const s = useApp.getState()
    const last = s.tagById.get(s.user.settings.lastMomentTagId ?? '')
    if (again && last) {
      save(addHighlight(before, at, last.id).marks, `Highlight “${last.name}”`)
      return
    }
    const resume = !video.paused
    video.pause()
    save(addHighlight(before, at).marks, 'Highlight')
    setField({ type: 'highlight', ms: at, isNew: true, resume, opener })
  }

  const close = (f: Field): void => {
    setField(null)
    if (f.resume) void videoRef.current?.play().catch(() => undefined)
    if (f.opener?.isConnected) f.opener.focus()
  }

  /** Put a tag on the moment of the open field, or none. */
  const choose = async (name: string | null): Promise<void> => {
    const f = field
    if (!f) return
    close(f)
    const tag = name ? await useApp.getState().ensureTag(name) : null
    const m = current()
    const index = m.moments.findIndex((x) => x.type === f.type && x.ms === f.ms)
    if (index < 0) return
    if (tag) updateSettings({ lastMomentTagId: tag.id })
    if ((m.moments[index].tagId ?? null) === (tag?.id ?? null)) return
    // For a new highlight, one Undo takes away the highlight and its tag together.
    save(
      setMomentTag(m, index, tag?.id ?? null),
      f.isNew ? undefined : tag ? `Tag "${tag.name}" on ${f.type}` : `Remove tag from ${f.type}`
    )
  }

  const jump = (ms: number): void => {
    if (videoRef.current) videoRef.current.currentTime = ms / 1000
  }

  const step = (dir: 1 | -1): void => {
    const v = videoRef.current
    if (!v) return
    // While playing, "previous" has to get past the mark you just went by.
    const slack = dir === -1 && !v.paused ? 600 : 20
    const to = stepToMark(current(), v.currentTime * 1000, dir, slack)
    if (to !== null) jump(to)
  }

  const toggleLoopPart = (): void =>
    updateSettings({ loopPart: !useApp.getState().user.settings.loopPart })

  useEffect(() => {
    const cleanups = [
      registerPlayerAction('markStart', () => mark('start')),
      registerPlayerAction('markEnd', () => mark('end')),
      registerPlayerAction('markGoal', () => mark('goal')),
      registerPlayerAction('markHighlight', () => highlight(false, null)),
      registerPlayerAction('markHighlightAgain', () => highlight(true, null)),
      registerPlayerAction('prevMark', () => step(-1)),
      registerPlayerAction('nextMark', () => step(1)),
      registerPlayerAction('toggleLoopPart', toggleLoopPart)
    ]
    return () => cleanups.forEach((c) => c())
  })

  // A click somewhere else closes the tag field. The highlight stays as it is.
  useEffect(() => {
    if (!field) return
    const onDown = (e: MouseEvent): void => {
      if (!popRef.current?.contains(e.target as Node)) setField(null)
    }
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [field])

  useEffect(() => {
    const at = focusAt.current
    if (at === null) return
    focusAt.current = null
    const crosses = listRef.current?.querySelectorAll<HTMLElement>('.mk-x')
    const target = crosses?.[Math.min(at, crosses.length - 1)] ?? highlightRef.current
    target?.focus()
  })

  // The tags used on moments come first, and the one that is chosen already before those.
  const fieldTag = field
    ? marks?.moments.find((x) => x.type === field.type && x.ms === field.ms)?.tagId
    : undefined
  const chosenId = fieldTag ?? lastTag?.id
  const open = field !== null
  const first = useMemo(() => {
    if (!open) return []
    const used = tagsOnMoments(useApp.getState().user.clips)
    const names = useApp.getState().tagById
    const rest = [...used]
      .filter((id) => id !== chosenId)
      .sort((a, b) => (names.get(a)?.name ?? '').localeCompare(names.get(b)?.name ?? ''))
    return chosenId ? [chosenId, ...rest] : rest
  }, [open, chosenId])

  const hasPart = marks?.startMs !== undefined || marks?.endMs !== undefined

  return (
    <>
      <div className="mk-tools" role="group" aria-label="Marks for a montage">
        <button
          type="button"
          className="btn small"
          data-tip="The part you want in a montage starts here"
          onClick={() => mark('start')}
        >
          <Shape kind="start" />
          Begin
          <KeyHint>{chord('markStart')}</KeyHint>
        </button>
        <button
          type="button"
          className="btn small"
          data-tip="The part you want in a montage ends here"
          onClick={() => mark('end')}
        >
          <Shape kind="end" />
          End
          <KeyHint>{chord('markEnd')}</KeyHint>
        </button>
        <button
          type="button"
          className="btn small"
          data-tip="The moment that falls on the beat"
          onClick={() => mark('goal')}
        >
          <Shape kind="goal" />
          Goal
          <KeyHint>{chord('markGoal')}</KeyHint>
        </button>
        <button
          ref={highlightRef}
          type="button"
          className="btn small"
          data-tip="Something worth showing, like a shot or a flip reset"
          onClick={(e) => highlight(false, e.currentTarget)}
        >
          <Shape kind="highlight" />
          Highlight
          <KeyHint>{chord('markHighlight')}</KeyHint>
        </button>
        {lastTag && (
          <button
            type="button"
            className="btn small mk-again"
            data-tip="A highlight with the same tag as the last one"
            aria-label={`Highlight with ${lastTag.name}`}
            onClick={() => highlight(true, null)}
          >
            <Shape kind="highlight" />
            <span className="mk-again-name">{lastTag.name}</span>
            <KeyHint>{chord('markHighlightAgain')}</KeyHint>
          </button>
        )}
        <span className="mk-space" />
        <button
          type="button"
          className="btn small icon"
          aria-label="Previous mark"
          data-tip={`Previous mark (${chord('prevMark')})`}
          disabled={items.length === 0}
          onClick={() => step(-1)}
        >
          <ChevronsLeft size={15} />
        </button>
        <button
          type="button"
          className="btn small icon"
          aria-label="Next mark"
          data-tip={`Next mark (${chord('nextMark')})`}
          disabled={items.length === 0}
          onClick={() => step(1)}
        >
          <ChevronsRight size={15} />
        </button>
        <button
          type="button"
          className={'btn small' + (settings.loopPart ? ' on' : '')}
          aria-pressed={settings.loopPart}
          data-tip={
            hasPart || !settings.loopPart
              ? 'Play only from begin to end, over and over'
              : 'This clip has no begin or end, so it plays as normal'
          }
          onClick={toggleLoopPart}
        >
          <Repeat1 size={14} />
          Loop marked part
          <KeyHint>{chord('toggleLoopPart')}</KeyHint>
        </button>
      </div>

      {items.length > 0 && (
        <div ref={listRef} className="mk-list" role="list" aria-label="Marks">
          {items.map((item, i) => {
            const tag = item.tagId ? tagById.get(item.tagId)?.name : undefined
            const label = KIND_LABEL[item.kind]
            const moment = item.ref.kind === 'moment'
            return (
              <span key={item.id} className="mk-item" role="listitem">
                <button
                  type="button"
                  className="mk-jump"
                  data-tip="Jump here"
                  onClick={() => jump(item.ms)}
                >
                  <Shape kind={item.kind} />
                  {label}
                  <span className="mono">{time(item.ms)}</span>
                </button>
                {moment && (
                  <button
                    type="button"
                    className={'mk-tag' + (tag ? '' : ' none')}
                    aria-label={
                      tag
                        ? `Change the tag ${tag} of the ${label.toLowerCase()} at ${time(item.ms)}`
                        : `Add a tag to the ${label.toLowerCase()} at ${time(item.ms)}`
                    }
                    onClick={(e) =>
                      setField({
                        type: item.kind as Moment['type'],
                        ms: item.ms,
                        isNew: false,
                        resume: false,
                        opener: e.currentTarget
                      })
                    }
                  >
                    {tag ?? '+ tag'}
                  </button>
                )}
                <button
                  type="button"
                  className="mk-x"
                  aria-label={`Remove the ${label.toLowerCase()} at ${time(item.ms)}`}
                  onClick={(e) => {
                    // A click without a mouse position comes from the keyboard.
                    if (e.detail === 0) focusAt.current = i
                    save(removeMark(current(), item.ref), `Remove ${label.toLowerCase()}`)
                  }}
                >
                  <X size={13} />
                </button>
              </span>
            )
          })}
        </div>
      )}

      {field && (
        <div
          ref={popRef}
          className="mk-pop"
          role="dialog"
          aria-label={`Tag for this ${field.type}`}
          onKeyDown={(e) => {
            // Tab goes round inside the popup.
            if (e.key === 'Tab') {
              e.preventDefault()
              const stops = [
                ...e.currentTarget.querySelectorAll<HTMLElement>('input, button:not([tabindex])')
              ]
              const at = stops.indexOf(document.activeElement as HTMLElement)
              stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus()
            } else if (e.key === 'Escape') {
              e.stopPropagation()
              close(field)
            }
          }}
        >
          <span className="h-label">
            Tag for this {field.type} at {time(field.ms)}
          </span>
          <TagInput
            autoFocus
            inline
            first={first}
            pickFirst={!!chosenId}
            placeholder="Find or make a tag"
            onAdd={(name) => void choose(name)}
            onEmptyEnter={() => void choose(null)}
            onEscape={() => close(field)}
          />
          <button type="button" className="btn small" onClick={() => void choose(null)}>
            No tag
            {field.isNew && <KeyHint>Esc</KeyHint>}
          </button>
        </div>
      )}
    </>
  )
}
