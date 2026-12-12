import { Check, Film, Play, Star, Undo2, Volume2, VolumeX, X } from 'lucide-react'
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { effectiveKeymap, formatChord } from '@shared/keymap'
import { playPart, withinPart } from '@shared/marks'
import {
  answerRank,
  canNotSure,
  canUndoRank,
  currentMatch,
  notSure,
  pickCompare,
  questionsLeft,
  rankMeter,
  type RankState,
  setUseRatings,
  skipRank,
  startRanking,
  undoRank
} from '@shared/ranking'
import type { Clip, Project } from '@shared/types'
import { trackLevels } from '@shared/userLogic'
import { fmtDay, fmtSeconds, fmtTime, plural } from '../lib/format'
import { registerRankMode } from '../lib/hotkeys'
import { Mixer } from '../lib/mixer'
import { useApp, useSettings } from '../lib/store'
import { KeyHint } from './KeyHint'
import { RankMeterPanel } from './RankMeter'
import { TagPills } from './TagPills'

/** How far the keys jump back or forward in a video. */
const SEEK_STEP = 5

/** What the keys can do with one of the two videos. */
interface VideoControls {
  toggle: () => void
  jump: (dir: 1 | -1) => void
}

/** Everything in rank mode that Tab can go to. */
const FOCUSABLE = 'button:not(:disabled), input, [href], [tabindex]:not([tabindex="-1"])'

/**
 * One of the two clips: a looping video with all its audio tracks. It plays only after you click it,
 * each clip on its own, and has a bar to jump back and forth. With Only play marked part on it stays
 * between the begin and end mark of the clip.
 */
function RankClip({
  clipKey,
  clip,
  controls
}: {
  clipKey: string
  clip: Clip | undefined
  controls: React.Ref<VideoControls>
}): React.JSX.Element {
  const videoRef = useRef<HTMLVideoElement>(null)
  const fillRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const timeRef = useRef<HTMLSpanElement>(null)
  // The video stays silent until its audio tracks are there, so you never hear only a part.
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [duration, setDuration] = useState(0)
  const [failed, setFailed] = useState(false)
  const mixerRef = useRef<Mixer | null>(null)
  const volume = useApp((s) => s.user.settings.masterVolume)
  const muted = useApp((s) => s.user.settings.masterMuted)
  const marks = useApp((s) => s.user.clips[clipKey]?.marks)
  const onlyPart = useApp((s) => s.user.settings.rankOnlyPart)
  const marked = playPart(marks, duration)
  const from = onlyPart ? marked?.from : undefined
  const to = onlyPart ? marked?.to : undefined

  /** The part the video stays in, or null when it plays whole. */
  const stayIn = (): { from: number; to: number } | null =>
    from === undefined || to === undefined ? null : { from, to }

  // Brings the video into the part, when the clip is loaded and when the switch goes on.
  useEffect(() => {
    const v = videoRef.current
    if (!v || from === undefined || to === undefined) return
    if (v.currentTime < from || v.currentTime > to) v.currentTime = from
  }, [from, to])

  // The video with a mixer for its tracks, at the volumes the player uses for this clip.
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    let gone = false
    const mixer = new Mixer(v)
    const st = useApp.getState().user.settings
    mixer.setMaster(st.masterVolume, st.masterMuted)
    mixerRef.current = mixer
    v.src = `clip://video/${clipKey}`
    window.api
      .prepareAudio(clipKey)
      .then(async (p) => {
        if (gone) return
        const s = useApp.getState()
        const levels = trackLevels(
          s.user.settings,
          s.clips.get(clipKey)?.files[0]?.path ?? '',
          p.tracks.map((t) => t.label)
        )
        await mixer.load(p, Object.fromEntries(p.tracks.map((t, i) => [t.label, levels[i].volume])))
        if (gone) return
        levels.forEach((l, i) => l.muted && mixer.setMuted(i, true))
        setReady(true)
      })
      // Without the tracks the video's own sound still works.
      .catch(() => {
        if (!gone) setReady(true)
      })
    // Let go of the files when the clip leaves the screen.
    return () => {
      gone = true
      mixerRef.current = null
      mixer.destroy()
      v.pause()
      v.removeAttribute('src')
      v.load()
    }
  }, [clipKey])

  useEffect(() => {
    const v = videoRef.current
    if (v) v.muted = !ready
  }, [ready])

  useEffect(() => {
    mixerRef.current?.setMaster(volume, muted)
  }, [volume, muted])

  // The progress bar, drawn straight into the DOM so it does not re-render the screen.
  useEffect(() => {
    let raf = 0
    const tick = (): void => {
      const v = videoRef.current
      if (v) {
        // Only the marked part: back to its begin at its end, and never play from well before it.
        if (from !== undefined && to !== undefined && !v.paused && !v.seeking) {
          if (v.currentTime >= to - 0.01 || v.currentTime < from - 0.3) v.currentTime = from
        }
        const pct = v.duration > 0 ? Math.min(100, (v.currentTime / v.duration) * 100) : 0
        if (fillRef.current) fillRef.current.style.width = `${pct}%`
        if (headRef.current) headRef.current.style.left = `${pct}%`
        if (timeRef.current) timeRef.current.textContent = fmtSeconds(v.currentTime)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [from, to])

  const toggle = (): void => {
    const v = videoRef.current
    if (!v) return
    if (!v.paused) {
      v.pause()
      return
    }
    // At the end of the marked part, playing starts it again.
    const part = stayIn()
    if (part && (v.currentTime >= part.to - 0.05 || v.currentTime < part.from - 0.05))
      v.currentTime = part.from
    void v.play().catch(() => undefined)
  }

  useImperativeHandle(controls, () => ({
    toggle,
    jump: (dir) => {
      const v = videoRef.current
      if (!v || !v.duration) return
      v.currentTime = withinPart(stayIn(), v.duration, v.currentTime + dir * SEEK_STEP)
    }
  }))

  const seek = (e: React.PointerEvent<HTMLDivElement>): void => {
    const v = videoRef.current
    if (!v || !v.duration) return
    const rect = e.currentTarget.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    v.currentTime = withinPart(stayIn(), v.duration, ratio * v.duration)
  }

  /** A time as a place on the bar. */
  const percent = (seconds: number): number => Math.min(100, (seconds / duration) * 100)

  return (
    <>
      <button
        type="button"
        className={'rank-video' + (playing ? ' on' : '')}
        aria-label={playing ? 'Pause clip' : 'Play clip'}
        onClick={toggle}
      >
        <video
          ref={videoRef}
          crossOrigin="anonymous"
          preload="auto"
          loop={to === undefined}
          playsInline
          poster={clip?.hasThumb ? `clip://thumb/${clipKey}` : undefined}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={(e) => {
            if (from === undefined) return
            e.currentTarget.currentTime = from
            void e.currentTarget.play().catch(() => undefined)
          }}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
          onError={() => setFailed(true)}
        />
        {(failed || !clip) && (
          <span className="rank-failed">
            <Film size={28} strokeWidth={1.5} />
            {clip ? 'This video cannot be played' : 'Clip not in your library right now'}
          </span>
        )}
        {!playing && !failed && clip && (
          <span className="rank-play">
            <Play size={26} fill="currentColor" strokeWidth={0} />
          </span>
        )}
      </button>
      <div className="timeline-row">
        <span ref={timeRef} className="t">
          0:00
        </span>
        <div
          className="seek"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            seek(e)
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1) seek(e)
          }}
        >
          <div className="track">
            <div ref={fillRef} className="fill" />
          </div>
          {marked && (
            <div className="mk-layer" aria-hidden="true">
              {onlyPart && (
                // The rest of the bar is out of reach while only the marked part plays.
                <>
                  <div className="mk-dim" style={{ left: 0, width: `${percent(marked.from)}%` }} />
                  <div className="mk-dim" style={{ left: `${percent(marked.to)}%`, right: 0 }} />
                </>
              )}
              <div
                className="mk-part"
                style={{
                  left: `${percent(marked.from)}%`,
                  width: `${percent(marked.to) - percent(marked.from)}%`
                }}
              />
              {/* The same brackets as in the player, only here they cannot be dragged. */}
              {marks?.startMs !== undefined && (
                <span className="mk-edge start" style={{ left: `${percent(marked.from)}%` }} />
              )}
              {marks?.endMs !== undefined && (
                <span className="mk-edge end" style={{ left: `${percent(marked.to)}%` }} />
              )}
            </div>
          )}
          <div ref={headRef} className="head" />
        </div>
        <span className="t muted rank-total">
          {fmtSeconds(duration || (clip?.durationMs ?? 0) / 1000)}
        </span>
      </div>
    </>
  )
}

/** What you know about a clip, under its video. */
function RankInfo({
  clipKey,
  clip
}: {
  clipKey: string
  clip: Clip | undefined
}): React.JSX.Element {
  const user = useApp((s) => s.user.clips[clipKey])
  const tagById = useApp((s) => s.tagById)
  const rating = user?.rating ?? 0
  const tags = (user?.tags ?? []).map((id) => tagById.get(id)?.name).filter((n): n is string => !!n)
  const note = (user?.note ?? '').trim().replace(/\s+/g, ' ')
  return (
    <div className="rank-info">
      <span className="rank-line">
        {clip && (
          <b>
            {fmtDay(clip.date)}, {fmtTime(clip.date)}
          </b>
        )}
        {rating > 0 && (
          <span className="rating-mini">
            <Star size={13} fill="currentColor" strokeWidth={0} />
            {rating}
          </span>
        )}
      </span>
      {tags.length > 0 && <TagPills tags={tags} className="ord-tags" />}
      {note && <span className="rank-note">{note}</span>}
    </div>
  )
}

/**
 * Rank mode: two clips side by side, the better one goes higher in the order. The clip on the left is
 * the one being placed. Every clip that finds its place is saved at once.
 */
export function ProjectRank({
  project,
  queue,
  onClose
}: {
  project: Project
  /** The clips to rank, in the order they come up. */
  queue: string[]
  onClose: () => void
}): React.JSX.Element {
  const clips = useApp((s) => s.clips)
  const setOrder = useApp((s) => s.setProjectOrder)
  const updateSettings = useApp((s) => s.updateSettings)
  const settings = useSettings()
  const keymap = effectiveKeymap(settings.keymap)
  const [state, setState] = useState<RankState>(() => {
    const s = useApp.getState()
    return startRanking({
      order: project.order,
      queue,
      ratingOf: (k) => s.user.clips[k]?.rating ?? 0,
      canCompare: (k) => s.clips.has(k),
      useRatings: s.user.settings.rankUseRatings
    })
  })

  const rootRef = useRef<HTMLDivElement>(null)
  const leftVideo = useRef<VideoControls>(null)
  const rightVideo = useRef<VideoControls>(null)

  // For the keyboard: the focus moves into rank mode, Tab stays inside it, and closing gives the
  // focus back.
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const before = document.activeElement as HTMLElement | null
    root.focus()
    const onTab = (e: KeyboardEvent): void => {
      if (e.key !== 'Tab' || useApp.getState().confirm) return
      const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)]
      if (items.length === 0) return
      e.preventDefault()
      const at = items.indexOf(document.activeElement as HTMLElement)
      const step = e.shiftKey ? -1 : 1
      const next = at < 0 ? (e.shiftKey ? items.length - 1 : 0) : at + step
      items[(next + items.length) % items.length].focus()
    }
    window.addEventListener('keydown', onTab)
    return () => {
      window.removeEventListener('keydown', onTab)
      // The Rank button is off when everything got a place: then the first row of the order.
      if (before?.isConnected && !before.matches(':disabled, body')) before.focus()
      else document.querySelector<HTMLElement>('.ord-row')?.focus()
    }
  }, [])

  useEffect(() => {
    setOrder(project.id, state.order)
  }, [state.order, project.id, setOrder])

  useEffect(() => {
    // An Undo button of an earlier change would work on the order underneath this screen.
    const s = useApp.getState()
    for (const t of s.toasts) if (!t.sticky) s.dismissToast(t.id)
  }, [])

  // The same switch as Mute everything in the player, so it is remembered.
  const toggleSound = useCallback(
    () => updateSettings({ masterMuted: !useApp.getState().user.settings.masterMuted }),
    [updateSettings]
  )

  useEffect(
    () =>
      registerRankMode((id) => {
        if (id === 'back') onClose()
        else if (id === 'undo') setState(undoRank)
        else if (id === 'rankLeft') setState((s) => answerRank(s, 'left'))
        else if (id === 'rankRight') setState((s) => answerRank(s, 'right'))
        else if (id === 'rankEqual') setState((s) => answerRank(s, 'equal'))
        else if (id === 'rankSkip') setState(skipRank)
        else if (id === 'rankNotSure') setState(notSure)
        else if (id === 'rankLeftBack') leftVideo.current?.jump(-1)
        else if (id === 'rankLeftPlay') leftVideo.current?.toggle()
        else if (id === 'rankLeftForward') leftVideo.current?.jump(1)
        else if (id === 'rankRightBack') rightVideo.current?.jump(-1)
        else if (id === 'rankRightPlay') rightVideo.current?.toggle()
        else if (id === 'rankRightForward') rightVideo.current?.jump(1)
        else if (id === 'rankMute') toggleSound()
      }),
    [onClose, toggleSound]
  )

  const hint = (id: string): React.JSX.Element | null => {
    const chord = keymap[id]?.[0]
    return chord ? <KeyHint>{formatChord(chord)}</KeyHint> : null
  }

  const match = currentMatch(state)
  const left = questionsLeft(state)
  const meter = useMemo(() => rankMeter(state), [state])
  const sure = canNotSure(state)

  const side = (which: 'left' | 'right', key: string): React.JSX.Element => (
    <section
      className="rank-side"
      aria-label={which === 'left' ? 'Left clip' : 'Right clip'}
      data-key={key}
    >
      <div className="rank-title">
        <h2>
          {which === 'left' ? 'New clip' : `Number ${state.order.indexOf(key) + 1} in the order`}
        </h2>
        {settings.showKeyHints && (
          <span className="rank-keys">
            {hint(which === 'left' ? 'rankLeftBack' : 'rankRightBack')} 5 s back
            {hint(which === 'left' ? 'rankLeftPlay' : 'rankRightPlay')} play
            {hint(which === 'left' ? 'rankLeftForward' : 'rankRightForward')} 5 s forward
          </span>
        )}
      </div>
      <RankClip
        key={key}
        clipKey={key}
        clip={clips.get(key)}
        controls={which === 'left' ? leftVideo : rightVideo}
      />
      <RankInfo clipKey={key} clip={clips.get(key)} />
      <button
        type="button"
        className="btn primary lg"
        onClick={() => setState((s) => answerRank(s, which))}
      >
        {which === 'left' ? 'Left is better' : 'Right is better'}
        {hint(which === 'left' ? 'rankLeft' : 'rankRight')}
      </button>
    </section>
  )

  return (
    <div ref={rootRef} className="rank" role="dialog" aria-label="Rank mode" tabIndex={-1}>
      <div className="rank-head">
        <h1>Ranking: {project.name}</h1>
        {match && (
          <span className="muted">
            Clip {state.index + 1} of {state.queue.length} · about {plural(left, 'question')} left
          </span>
        )}
        <span className="rank-space" />
        <label
          className="rank-ratings"
          data-tip="A clip with a begin or end mark plays only that part, again and again. The player has its own switch."
        >
          Only play marked part
          <button
            type="button"
            role="switch"
            aria-checked={settings.rankOnlyPart}
            className={'switch' + (settings.rankOnlyPart ? ' on' : '')}
            onClick={(e) => {
              // After a mouse click the keys are free again, with the keyboard the focus stays.
              if (e.detail > 0) e.currentTarget.blur()
              updateSettings({ rankOnlyPart: !settings.rankOnlyPart })
            }}
          />
        </label>
        <label
          className="rank-ratings"
          data-tip="Only compare a clip with clips around the same star rating. A clip without stars is compared with everything."
        >
          Use star ratings
          <button
            type="button"
            role="switch"
            aria-checked={settings.rankUseRatings}
            className={'switch' + (settings.rankUseRatings ? ' on' : '')}
            onClick={(e) => {
              e.currentTarget.blur()
              const on = !settings.rankUseRatings
              updateSettings({ rankUseRatings: on })
              setState((s) => setUseRatings(s, on))
            }}
          />
        </label>
        <button
          type="button"
          className="btn"
          aria-pressed={settings.masterMuted}
          data-tip="Also the Mute everything switch of the player"
          onClick={toggleSound}
        >
          {settings.masterMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          {settings.masterMuted ? 'Sound off' : 'Sound on'}
          {hint('rankMute')}
        </button>
        <button
          type="button"
          className="btn"
          disabled={!canUndoRank(state)}
          onClick={() => setState(undoRank)}
        >
          <Undo2 size={16} />
          Undo
          {hint('undo')}
        </button>
        <button type="button" className="btn" onClick={onClose}>
          <X size={16} />
          Stop
          {hint('back')}
        </button>
      </div>

      {match ? (
        <>
          <div className="rank-pair">
            {side('left', match.key)}
            {side('right', match.against)}
          </div>
          <RankMeterPanel
            meter={meter}
            turn={state.index}
            clips={clips}
            onPick={(key) => setState((s) => pickCompare(s, key))}
          />
          <div className="rank-foot">
            <button
              type="button"
              className="btn"
              data-tip="Put the new clip right after the other one"
              onClick={() => setState((s) => answerRank(s, 'equal'))}
            >
              Equal
              {hint('rankEqual')}
            </button>
            <span data-tip={sure ? undefined : 'No other clip to compare with here'}>
              <button
                type="button"
                className="btn"
                disabled={!sure}
                data-tip={
                  sure
                    ? 'Compare with a neighbour of this clip instead. Nothing is ruled out until you answer.'
                    : undefined
                }
                onClick={() => setState(notSure)}
              >
                Not sure
                {hint('rankNotSure')}
              </button>
            </span>
            <button
              type="button"
              className="btn ghost"
              data-tip="Leave this clip without a place for now"
              onClick={() => setState(skipRank)}
            >
              Skip
              {hint('rankSkip')}
            </button>
          </div>
        </>
      ) : (
        <div className="empty">
          <Check size={48} strokeWidth={1.25} />
          <h2>
            {state.placed > 0
              ? `${plural(state.placed, 'clip')} got a place`
              : 'No clips got a place'}
          </h2>
          <span>
            {state.skipped > 0
              ? `${plural(state.skipped, 'clip')} skipped, still under To place. `
              : ''}
            The order is best first. Reverse turns it around.
          </span>
          <button type="button" className="btn primary lg" autoFocus onClick={onClose}>
            Back to the order
          </button>
        </div>
      )}
    </div>
  )
}
