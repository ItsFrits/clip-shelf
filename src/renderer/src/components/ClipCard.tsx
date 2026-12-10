import { Check, Film, Star } from 'lucide-react'
import { memo } from 'react'
import type { Clip } from '@shared/types'
import { countedTag, momentCounts } from '@shared/marks'
import { projectsLabel } from '@shared/projects'
import { clipStatus, EMPTY_CLIP_USER } from '@shared/userLogic'
import { STATUS_COLOR, STATUS_LABEL } from '../lib/filter'
import { fmtBytes, fmtDay, fmtDuration, fmtTime } from '../lib/format'
import { useApp } from '../lib/store'
import { MarkBadge } from './MarkBadge'
import { TagPills } from './TagPills'

interface Props {
  clip: Clip
  /** Show the date next to the time (when clips are not grouped by day). */
  showDate: boolean
}

function ClipCardBase({ clip, showDate }: Props): React.JSX.Element {
  const user = useApp((s) => s.user.clips[clip.key]) ?? EMPTY_CLIP_USER
  const selected = useApp((s) => s.selected.has(clip.key))
  const anySelected = useApp((s) => s.selected.size > 0)
  const tagById = useApp((s) => s.tagById)
  const folderName = useApp(
    (s) => s.folders.find((f) => f.id === clip.files[0]?.folderId)?.name ?? ''
  )
  const offline = useApp((s) => {
    const online = new Set(s.folders.filter((f) => f.online).map((f) => f.id))
    return !clip.files.some((f) => online.has(f.folderId))
  })

  // Inside a project: the place of the clip in its order, when it has one.
  const place = useApp((s) => {
    if (!s.projectId) return 0
    const p = s.user.projects.find((x) => x.id === s.projectId)
    return p ? p.order.indexOf(clip.key) + 1 : 0
  })

  const inProject = useApp((s) => s.projectId !== null)

  // For a used clip, the tooltip on its status names the projects it is in.
  const projectNames = useApp((s) => (user.used ? projectsLabel(s.user.projects, clip.key) : ''))

  // When you sort on name or size, that part of the card lights up so you can see what the order is based on.
  const sortedOnName = useApp((s) => s.user.settings.sortRules.some((r) => r.field === 'name'))
  const sortedOnSize = useApp((s) => s.user.settings.sortRules.some((r) => r.field === 'size'))

  const status = clipStatus(user)
  const counts = momentCounts(user.marks)
  const known = user.tags.flatMap((id) => tagById.get(id) ?? [])
  const tags = known.map((t) => countedTag(t.name, counts.get(t.id)))
  const tagNamesLower = known.map((t) => t.name.toLowerCase())
  const suggestion = clip.hints.find(
    (h) => !user.ignoredHints.includes(h) && !tagNamesLower.includes(h.toLowerCase())
  )
  const hasAux = clip.files.some((f) => f.audioPath)
  const trackCount = clip.audioTracks ? clip.audioTracks.length + (hasAux ? 1 : 0) : 0

  const onClick = (e: React.MouseEvent): void => {
    const s = useApp.getState()
    if (e.shiftKey) s.select(clip.key, 'range')
    else if (e.ctrlKey || e.metaKey || s.selected.size > 0) s.select(clip.key, 'toggle')
    else s.openPlayer(clip.key)
  }

  return (
    <div
      className={
        'card' +
        (selected ? ' selected' : '') +
        (offline ? ' offline' : '') +
        (anySelected ? ' has-selection' : '')
      }
      draggable
      onClick={onClick}
      onDragStart={(e) => {
        e.preventDefault()
        const s = useApp.getState()
        s.startDrag(s.selected.has(clip.key) ? [...s.selected] : [clip.key])
      }}
    >
      <div className="thumb">
        {clip.hasThumb ? (
          <img src={`clip://thumb/${clip.key}`} alt="" draggable={false} loading="lazy" />
        ) : (
          <div className="placeholder">
            <Film size={28} strokeWidth={1.5} />
          </div>
        )}
        <span className="badge tl">
          {folderName}
          {clip.files.length > 1 ? ` +${clip.files.length - 1}` : ''}
        </span>
        <span className="badge tr mono">{fmtDuration(clip.durationMs)}</span>
        {trackCount > 0 && (
          <span className="badge br">{trackCount === 1 ? '1 track' : `${trackCount} tracks`}</span>
        )}
        {offline && <span className="badge center">Drive offline</span>}
        {place > 0 && (
          <span className="badge bl mono" title={`Place ${place} in the order of this project`}>
            #{place}
          </span>
        )}
        <button
          type="button"
          className="check"
          aria-label={selected ? 'Deselect clip' : 'Select clip'}
          onClick={(e) => {
            e.stopPropagation()
            useApp.getState().select(clip.key, 'toggle')
          }}
        >
          <Check size={14} strokeWidth={3} />
        </button>
      </div>
      <div className="card-meta">
        <div className="left">
          <span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
            {showDate ? `${fmtDay(clip.date)}, ` : ''}
            {fmtTime(clip.date)}
          </span>
          <span
            className="status"
            style={{ color: STATUS_COLOR[status] }}
            title={status === 'used' && projectNames ? projectNames : undefined}
          >
            <span className="dot" style={{ background: STATUS_COLOR[status] }} />
            {STATUS_LABEL[status]}
          </span>
          {inProject && <MarkBadge clip={clip} />}
        </div>
        {user.rating > 0 && (
          <span className="rating-mini">
            <Star size={14} fill="currentColor" strokeWidth={0} />
            {user.rating}
          </span>
        )}
      </div>
      <TagPills tags={tags} className="card-tags">
        {suggestion && (
          <span
            className="pill suggest"
            title="Suggested from the folder name. Click to add it, right-click to ignore."
            onClick={(e) => {
              e.stopPropagation()
              void useApp.getState().addTagByName([clip.key], suggestion)
            }}
            onContextMenu={(e) => {
              e.preventDefault()
              e.stopPropagation()
              useApp
                .getState()
                .patch([clip.key], { set: { ignoredHints: [...user.ignoredHints, suggestion] } })
            }}
          >
            + {suggestion}
          </span>
        )}
      </TagPills>
      <div className="card-file" title={clip.files[0]?.path}>
        <span className={'cf-name' + (sortedOnName ? ' sorted' : '')}>{clip.name}</span>
        <span className={'cf-size' + (sortedOnSize ? ' sorted' : '')}>{fmtBytes(clip.size)}</span>
      </div>
    </div>
  )
}

export const ClipCard = memo(ClipCardBase)
