import { Flag } from 'lucide-react'
import { hasMarks, partLength } from '@shared/marks'
import type { Clip } from '@shared/types'
import { fmtPart, plural } from '../lib/format'
import { useApp } from '../lib/store'

/** In a project: that a clip has marks, and how long the marked part is. */
export function MarkBadge({ clip }: { clip: Clip }): React.JSX.Element | null {
  const marks = useApp((s) => s.user.clips[clip.key]?.marks)
  if (!hasMarks(marks)) return null
  const length = partLength(marks, clip.durationMs)
  const goals = marks.moments.filter((m) => m.type === 'goal').length
  const highlights = marks.moments.length - goals
  const what = [
    length === null ? 'No begin or end marked' : `Marked part: ${fmtPart(length)}`,
    goals > 0 ? 'Goal marked' : '',
    highlights > 0 ? plural(highlights, 'highlight') : ''
  ].filter(Boolean)
  return (
    <span className="mk-badge" data-tip={what.join('\n')}>
      <Flag size={11} strokeWidth={2.5} />
      {length === null ? 'Marked' : fmtPart(length)}
    </span>
  )
}
