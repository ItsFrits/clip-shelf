import { useEffect, useMemo, useRef, useState } from 'react'
import { capitalizeTagName, stepOption } from '@shared/userLogic'
import { useApp } from '../lib/store'
import { KeyHint } from './KeyHint'

interface Props {
  onAdd: (name: string) => void
  /** Tag ids that should not be offered (already on the clip). */
  exclude?: string[]
  placeholder?: string
  inputRef?: React.Ref<HTMLInputElement>
  menuUp?: boolean
  autoFocus?: boolean
  /** The typed text is thrown away when this changes, for example when another clip is shown. */
  resetKey?: string
  /** Tag ids that go on top of the list, in this order. */
  first?: string[]
  /**
   * For a field that asks for one tag: Enter on an empty field calls this, unless an option is
   * chosen with the arrow keys or `pickFirst` is on.
   */
  onEmptyEnter?: () => void
  /** Enter on an empty field takes the first tag of the list. */
  pickFirst?: boolean
  /** Told which tag name Enter would take right now, or null for none. */
  onChoice?: (name: string | null) => void
  /** Called for Esc instead of just leaving the field. */
  onEscape?: () => void
  /** The list is part of the popup the field is in, and stays open. */
  inline?: boolean
}

/** Type to find a tag, or create a new one. Enter adds the highlighted tag. */
export function TagInput({
  onAdd,
  exclude = [],
  placeholder,
  inputRef,
  menuUp,
  autoFocus,
  resetKey,
  first,
  onEmptyEnter,
  pickFirst,
  onChoice,
  onEscape,
  inline
}: Props): React.JSX.Element {
  const tags = useApp((s) => s.user.tags)
  const capitalize = useApp((s) => s.user.settings.capitalizeTags)
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  // True once the user moved the highlight with the arrow keys. Then Enter takes that option.
  const [moved, setMoved] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  // Start empty on another clip. The input itself stays, so it keeps the focus.
  const [seenKey, setSeenKey] = useState(resetKey)
  if (seenKey !== resetKey) {
    setSeenKey(resetKey)
    setText('')
    setActive(0)
    setMoved(false)
    setOpen(false)
  }

  const clean = text.trim()
  const options = useMemo(() => {
    const q = clean.toLowerCase()
    const top = new Map((first ?? []).map((id, i) => [id, i]))
    const place = (id: string): number => top.get(id) ?? top.size
    return tags
      .filter((t) => !exclude.includes(t.id) && t.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const as = a.name.toLowerCase().startsWith(q) ? 0 : 1
        const bs = b.name.toLowerCase().startsWith(q) ? 0 : 1
        return as - bs || place(a.id) - place(b.id) || a.name.localeCompare(b.name)
      })
      .slice(0, 30)
  }, [tags, clean, exclude, first])
  const exact = tags.some((t) => t.name.toLowerCase() === clean.toLowerCase())
  const canCreate = clean !== '' && !exact
  const count = options.length + (canCreate ? 1 : 0)
  // The option Enter will pick. Typing a name that already exists picks that tag, not the first partial match.
  const exactIndex = options.findIndex((t) => t.name.toLowerCase() === clean.toLowerCase())
  // Enter on this empty field means "no tag", so no option is highlighted.
  const none = !!onEmptyEnter && !pickFirst && !moved && clean === ''
  const chosen = none
    ? -1
    : moved || exactIndex < 0
      ? Math.min(active, Math.max(0, count - 1))
      : exactIndex
  // Whether Enter takes the highlighted option right now.
  const takes = clean !== '' || (!!onEmptyEnter && !none && count > 0)

  const wouldTake = takes
    ? chosen < options.length
      ? (options[chosen]?.name ?? null)
      : clean
    : null
  useEffect(() => {
    onChoice?.(wouldTake)
  }, [wouldTake, onChoice])

  // Keep the highlighted option in sight, the list scrolls when it is long.
  useEffect(() => {
    if (moved) menuRef.current?.querySelector('.opt.active')?.scrollIntoView({ block: 'nearest' })
  }, [moved, chosen])

  const choose = (index: number): void => {
    const name = index < options.length ? options[index].name : clean
    if (!name) return
    onAdd(name)
    setText('')
    setActive(0)
    setMoved(false)
  }

  return (
    <div className="taginput">
      <input
        ref={inputRef}
        className="field"
        style={{ width: '100%' }}
        value={text}
        autoFocus={autoFocus}
        placeholder={placeholder ?? 'Add a tag…'}
        onChange={(e) => {
          setText(e.target.value)
          setActive(0)
          setMoved(false)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => !inline && setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActive(stepOption(chosen, 1, count))
            setMoved(true)
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive(chosen < 0 ? Math.max(0, count - 1) : stepOption(chosen, -1, count))
            setMoved(true)
          } else if (e.key === 'Enter') {
            e.preventDefault()
            if (takes) choose(chosen)
            else onEmptyEnter?.()
          } else if (e.key === 'Escape' && onEscape) {
            e.stopPropagation()
            onEscape()
          } else if (e.key === 'Escape') {
            // With the list open, Esc only closes the list. The app does not get to see it, or it
            // would close the clip too.
            if (open && count > 0) e.stopPropagation()
            setText('')
            setOpen(false)
            ;(e.target as HTMLInputElement).blur()
          }
        }}
      />
      {(open || inline) && count > 0 && (
        <div ref={menuRef} className={'menu' + (menuUp ? ' up' : '') + (inline ? ' inline' : '')}>
          {options.map((t, i) => (
            <button
              key={t.id}
              type="button"
              tabIndex={inline ? -1 : undefined}
              className={'opt' + (i === chosen ? ' active' : '')}
              onMouseDown={(e) => {
                e.preventDefault()
                choose(i)
              }}
            >
              <span>{t.name}</span>
              {i === chosen && takes && <KeyHint>Enter</KeyHint>}
            </button>
          ))}
          {canCreate && (
            <button
              type="button"
              tabIndex={inline ? -1 : undefined}
              className={'opt' + (options.length === chosen ? ' active' : '')}
              onMouseDown={(e) => {
                e.preventDefault()
                choose(options.length)
              }}
            >
              <span>
                Create <b>“{capitalize ? capitalizeTagName(clean) : clean}”</b>
              </span>
              {options.length === chosen && clean !== '' && <KeyHint>Enter</KeyHint>}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
