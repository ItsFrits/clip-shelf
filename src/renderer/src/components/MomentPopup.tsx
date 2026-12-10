import { useCallback, useMemo, useRef, useState } from 'react'
import { matchingNotes, NOTE_MAX, notesOnMoments } from '@shared/marks'
import { useApp } from '../lib/store'
import { KeyHint } from './KeyHint'
import { TagInput } from './TagInput'

/**
 * Asks for the tag and the note of one moment. Enter in either field is done, Esc leaves the moment
 * as it was, and Tab goes round inside the popup.
 */
export function MomentPopup({
  popRef,
  title,
  label,
  first,
  hasTag,
  note: initialNote,
  onDone,
  onCancel
}: {
  popRef: React.Ref<HTMLDivElement>
  title: string
  label: string
  /** Tag ids that go on top of the list. */
  first: string[]
  /** The first of those is chosen already, so Enter takes it. */
  hasTag: boolean
  note: string
  /** `tag` is a tag name, or null for no tag. */
  onDone: (tag: string | null, note: string) => void
  onCancel: () => void
}): React.JSX.Element {
  const [note, setNote] = useState(initialNote)
  // What was typed, which the suggestions go by. The arrows put a suggestion in the field.
  const [typed, setTyped] = useState('')
  const [picked, setPicked] = useState(-1)
  const known = useMemo(() => notesOnMoments(useApp.getState().user.clips), [])
  const suggestions = matchingNotes(known, typed)
  // The tag Enter would take in the tag field, so it comes along when Enter is pressed elsewhere.
  const tag = useRef<string | null>(null)
  const onChoice = useCallback((name: string | null) => {
    tag.current = name
  }, [])

  const step = (dir: 1 | -1): void => {
    if (suggestions.length === 0) return
    const count = suggestions.length
    const next = picked < 0 ? (dir === 1 ? 0 : count - 1) : (picked + dir + count) % count
    setPicked(next)
    setNote(suggestions[next])
  }

  return (
    <div
      ref={popRef}
      className="mk-pop"
      role="dialog"
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key === 'Tab') {
          e.preventDefault()
          const stops = [
            ...e.currentTarget.querySelectorAll<HTMLElement>('input, button:not([tabindex])')
          ]
          const at = stops.indexOf(document.activeElement as HTMLElement)
          stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus()
        } else if (e.key === 'Escape') {
          e.stopPropagation()
          onCancel()
        }
      }}
    >
      <span className="h-label">{title}</span>
      <TagInput
        autoFocus
        inline
        first={first}
        pickFirst={hasTag}
        placeholder="Find or make a tag"
        onChoice={onChoice}
        onAdd={(name) => onDone(name, note)}
        onEmptyEnter={() => onDone(null, note)}
        onEscape={onCancel}
      />
      <input
        className="field"
        value={note}
        maxLength={NOTE_MAX}
        aria-label="Note"
        placeholder="Note (optional), like pass or shot"
        onChange={(e) => {
          setNote(e.target.value)
          setTyped(e.target.value)
          setPicked(-1)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            step(e.key === 'ArrowDown' ? 1 : -1)
          } else if (e.key === 'Enter') {
            e.preventDefault()
            onDone(tag.current, note)
          }
        }}
      />
      {suggestions.length > 0 && (
        <div className="mk-notes">
          {suggestions.map((n) => (
            <button
              key={n}
              type="button"
              tabIndex={-1}
              className={'pill' + (n === note ? ' on' : '')}
              // The focus stays where it is.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setNote(n)}
            >
              {n}
            </button>
          ))}
        </div>
      )}
      <div className="mk-pop-buttons">
        <button type="button" className="btn small" onClick={() => onDone(tag.current, note)}>
          Done
          <KeyHint>Enter</KeyHint>
        </button>
        <button type="button" className="btn small" onClick={() => onDone(null, note)}>
          No tag
        </button>
      </div>
    </div>
  )
}
