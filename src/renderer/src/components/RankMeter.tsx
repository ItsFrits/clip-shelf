import { Crosshair, Film } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { MeterClip, RankMeter } from '@shared/ranking'
import type { Clip, RankMeterMode, RankMeterSize } from '@shared/types'
import { fmtDay, fmtTime, plural } from '../lib/format'
import { motionMs } from '../lib/motion'
import { useApp, useSettings } from '../lib/store'

/** Width of one thumbnail in the row, per size setting. */
const THUMB_WIDTH: Record<RankMeterSize, number> = { small: 64, medium: 96, large: 136 }
/** Space between two thumbnails. The compared one is drawn bigger and overlaps its neighbours a bit. */
const SLOT_GAP = 8
/** The widest a stripe of the overview strip gets, so a short list does not become a few huge blocks. */
const MAX_STRIPE = 14
/** Room at both ends of the row, for the compared thumbnail that is bigger than its slot. */
const PAD = 16
/** How many thumbnails outside the visible part of the row are drawn too. */
const MARGIN = 6
/** The time the row takes to scroll to the compared clip, before the Animations settings change it. */
const SCROLL_MS = 380

const MODES: { id: RankMeterMode; label: string; tip: string }[] = [
  { id: 'thumbnails', label: 'Thumbnails', tip: 'The overview strip and the row of thumbnails' },
  { id: 'stripes', label: 'Stripes only', tip: 'Only the overview strip' },
  { id: 'off', label: 'Off', tip: 'Hide the rank meter' }
]

const WHY: Record<MeterClip['status'], string> = {
  compare: 'The new clip is compared with this clip now',
  possible: 'Click to compare the new clip with this clip instead',
  ruledOut: 'Ruled out by your answers, so it cannot be picked',
  ruledOutByStars: 'Skipped because of its star rating, so it cannot be picked',
  missing: 'Not in your library right now, so it is never compared with'
}

/** What the tooltip of a thumbnail says. */
function tipOf(c: MeterClip, clip: Clip | undefined, rating: number): string {
  const lines = [`Number ${c.number}`]
  if (clip) lines.push(`${fmtDay(clip.date)}, ${fmtTime(clip.date)}`)
  if (clip) lines.push(rating > 0 ? `${rating} ${rating === 1 ? 'star' : 'stars'}` : 'No stars')
  if (c.placed) lines.push('The last clip got its place here')
  lines.push(WHY[c.status])
  return lines.join('\n')
}

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n))

/** Pick a CSS variable of the theme, for what is drawn on the canvas. */
function themeColor(el: Element, name: string, fallback: string): string {
  return getComputedStyle(el).getPropertyValue(name).trim() || fallback
}

/**
 * The overview strip: one stripe per clip of the order, so the whole project fits in one look. The
 * part that can still be the place is lit, the rest is low and grey.
 */
function Stripes({
  meter,
  frame,
  onSeek
}: {
  meter: RankMeter
  /** The part the row shows now, as fractions of the whole, or null when there is no row. */
  frame: { left: number; width: number } | null
  onSeek: ((fraction: number, smooth: boolean) => void) | null
}): React.JSX.Element {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const read = (): void => setSize({ w: box.clientWidth, h: box.clientHeight })
    const watcher = new ResizeObserver(read)
    watcher.observe(box)
    read()
    return () => watcher.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || size.w === 0) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(size.w * dpr)
    canvas.height = Math.round(size.h * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size.w, size.h)
    const color = {
      possible: themeColor(canvas, '--accent', '#ff8f3f'),
      low: themeColor(canvas, '--border-2', '#3a4152'),
      faint: themeColor(canvas, '--border', '#2d3342'),
      compare: themeColor(canvas, '--text', '#ffffff'),
      placed: themeColor(canvas, '--s-tagged', '#4fd1a5')
    }
    const n = meter.clips.length
    if (n === 0) return
    const step = Math.min(size.w, n * MAX_STRIPE) / n
    const bar = (i: number, fill: string, height: number, minWidth: number): void => {
      const x = Math.floor(i * step)
      const w = Math.max(minWidth, Math.floor((i + 1) * step) - x - (step > 3 ? 1 : 0))
      ctx.fillStyle = fill
      ctx.fillRect(x - (w > step ? (w - step) / 2 : 0), size.h - height, w, height)
    }
    meter.clips.forEach((c, i) => {
      if (c.status === 'possible') bar(i, color.possible, size.h, 1)
      else if (c.status === 'missing') bar(i, color.faint, size.h * 0.2, 1)
      else if (c.status !== 'compare') bar(i, color.low, size.h * 0.3, 1)
    })
    // The two that matter are drawn last and a bit wider, so they never get lost between many.
    if (meter.compare >= 0) bar(meter.compare, color.compare, size.h, 3)
    if (meter.placed >= 0) bar(meter.placed, color.placed, size.h, 3)
  }, [meter, size])

  // The width the stripes take: all of the strip, unless there are so few that they would be fat.
  const drawn = Math.min(size.w, meter.clips.length * MAX_STRIPE)

  const seek = (e: React.PointerEvent<HTMLDivElement>, smooth: boolean): void => {
    if (!onSeek || drawn <= 0) return
    const rect = e.currentTarget.getBoundingClientRect()
    onSeek(clamp((e.clientX - rect.left) / drawn, 0, 1), smooth)
  }

  return (
    <div
      ref={boxRef}
      className={'rm-strip' + (onSeek ? ' seekable' : '')}
      aria-hidden="true"
      onPointerDown={(e) => {
        if (!onSeek) return
        e.currentTarget.setPointerCapture(e.pointerId)
        seek(e, true)
      }}
      onPointerMove={(e) => {
        if (e.buttons === 1) seek(e, false)
      }}
    >
      <canvas ref={canvasRef} style={{ width: size.w, height: size.h }} />
      {frame && (
        <div
          className="rm-frame"
          style={{ left: frame.left * drawn, width: frame.width * drawn }}
        />
      )}
    </div>
  )
}

/**
 * The rank meter under the two videos: where the new clip can still land in the order, the clip it is
 * compared with, and the choice getting smaller with every answer.
 */
export function RankMeterPanel({
  meter,
  turn,
  clips,
  onPick
}: {
  meter: RankMeter
  /** Counts the questions, so the row scrolls along also when the compared clip keeps its number. */
  turn: number
  clips: Map<string, Clip>
  /** Compare the new clip with this clip. */
  onPick: (key: string) => void
}): React.JSX.Element {
  const settings = useSettings()
  const update = useApp((s) => s.updateSettings)
  const mode = settings.rankMeter
  const slotWidth = THUMB_WIDTH[settings.rankMeterSize]
  const stride = slotWidth + SLOT_GAP
  const count = meter.clips.length
  const total = count * stride + 2 * PAD

  const rowRef = useRef<HTMLDivElement>(null)
  const animation = useRef(0)
  /** A click on a thumbnail moves the compared clip, but the row stays where it is. */
  const keepScroll = useRef(false)
  const shown = useRef(false)
  const [view, setView] = useState({ left: 0, width: 0 })

  // What part of the row is in view, read after the browser scrolled or resized it.
  useEffect(() => {
    const row = rowRef.current
    if (!row) return
    let frame = 0
    const read = (): void => {
      frame = 0
      setView((v) =>
        v.left === row.scrollLeft && v.width === row.clientWidth
          ? v
          : { left: row.scrollLeft, width: row.clientWidth }
      )
    }
    const queue = (): void => {
      if (!frame) frame = requestAnimationFrame(read)
    }
    row.addEventListener('scroll', queue, { passive: true })
    const watcher = new ResizeObserver(queue)
    watcher.observe(row)
    read()
    return () => {
      row.removeEventListener('scroll', queue)
      watcher.disconnect()
      if (frame) cancelAnimationFrame(frame)
    }
  }, [mode])

  const scrollTo = useCallback((target: number, smooth: boolean) => {
    const row = rowRef.current
    if (!row) return
    cancelAnimationFrame(animation.current)
    const to = clamp(target, 0, row.scrollWidth - row.clientWidth)
    const from = row.scrollLeft
    const ms = smooth ? motionMs(SCROLL_MS) : 0
    if (ms <= 0 || Math.abs(to - from) < 1) {
      row.scrollLeft = to
      return
    }
    const began = performance.now()
    const step = (now: number): void => {
      const t = Math.min(1, (now - began) / ms)
      row.scrollLeft = from + (to - from) * (1 - Math.pow(1 - t, 3))
      if (t < 1) animation.current = requestAnimationFrame(step)
    }
    animation.current = requestAnimationFrame(step)
  }, [])

  const center = useCallback(
    (index: number, smooth: boolean) => {
      const row = rowRef.current
      if (row) scrollTo(PAD + index * stride + stride / 2 - row.clientWidth / 2, smooth)
    },
    [scrollTo, stride]
  )

  // On every new question the row scrolls to the clip the new one is compared with.
  useEffect(() => {
    if (mode !== 'thumbnails' || meter.compare < 0) return
    if (keepScroll.current) keepScroll.current = false
    else center(meter.compare, shown.current)
    shown.current = true
  }, [mode, meter.compare, turn, center])

  useEffect(() => () => cancelAnimationFrame(animation.current), [])

  const places = useMemo(() => {
    const first = meter.gaps.indexOf(true)
    return { first, last: meter.gaps.lastIndexOf(true) }
  }, [meter.gaps])

  const first = clamp(Math.floor((view.left - PAD) / stride) - MARGIN, 0, Math.max(0, count - 1))
  const last = clamp(Math.ceil((view.left + view.width - PAD) / stride) + MARGIN, 0, count - 1)
  // The compared clip is always drawn, so the keyboard can always reach it.
  const drawn: number[] = []
  for (let i = first; i <= last; i++) drawn.push(i)
  if (meter.compare >= 0 && (meter.compare < first || meter.compare > last))
    drawn.push(meter.compare)

  const gapsInView: React.JSX.Element[] = []
  for (let i = first; i <= Math.min(last + 1, count); i++)
    if (meter.gaps[i])
      gapsInView.push(
        <span key={'gap' + i} className="rm-gap" style={{ left: PAD + i * stride }} />
      )

  const compareLeft = PAD + meter.compare * stride
  const lost =
    mode === 'thumbnails' &&
    meter.compare >= 0 &&
    view.width > 0 &&
    (compareLeft + stride < view.left || compareLeft > view.left + view.width)

  const info =
    meter.firstPlace > 0
      ? (meter.firstPlace === meter.lastPlace
          ? `Can still land on place ${meter.firstPlace}`
          : `Can still land on place ${meter.firstPlace} to ${meter.lastPlace}`) +
        ` · About ${plural(meter.questions, 'question')} for this clip`
      : ''

  const wheel = (e: React.WheelEvent<HTMLDivElement>): void => {
    // A mouse wheel turns the row sideways.
    cancelAnimationFrame(animation.current)
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY
  }

  const pick = (key: string): void => {
    keepScroll.current = true
    onPick(key)
  }

  const slot = (i: number): React.JSX.Element => {
    const c = meter.clips[i]
    const clip = clips.get(c.key)
    const rating = useApp.getState().user.clips[c.key]?.rating ?? 0
    const pickable = c.status === 'possible'
    return (
      <div
        key={c.key}
        className={'rm-slot ' + c.status + (c.placed ? ' placed' : '') + (pickable ? ' pick' : '')}
        style={{ left: PAD + i * stride + SLOT_GAP / 2 }}
        data-tip={tipOf(c, clip, rating)}
        tabIndex={c.status === 'compare' ? 0 : undefined}
        aria-label={c.status === 'compare' ? `Compared with number ${c.number}` : undefined}
        onClick={pickable ? () => pick(c.key) : undefined}
      >
        {c.placed && <span className="rm-placed">Placed at {c.number}</span>}
        <div className="rm-thumb">
          {c.status === 'missing' ? (
            <span className="rm-missing">?</span>
          ) : clip?.hasThumb ? (
            <img src={`clip://thumb/${c.key}`} alt="" draggable={false} decoding="async" />
          ) : (
            <Film size={18} strokeWidth={1.5} />
          )}
        </div>
        <span className="rm-num mono">{c.number}</span>
      </div>
    )
  }

  return (
    <div
      className={'rank-meter rm-' + settings.rankMeterSize}
      role="group"
      aria-label="Rank meter"
      style={{ '--rm-w': `${slotWidth}px` } as React.CSSProperties}
    >
      <div className="rm-head">
        {mode === 'off' ? (
          <span className="muted">Rank meter</span>
        ) : (
          <span className="rm-info">{info}</span>
        )}
        {mode === 'thumbnails' && meter.placed >= 0 && (
          <button
            type="button"
            className="rm-placed-link"
            data-tip="Scroll the row to the clip that got its place last"
            onClick={() => center(meter.placed, true)}
          >
            Last clip placed at {meter.placed + 1}
          </button>
        )}
        {mode === 'stripes' && meter.placed >= 0 && (
          <span className="rm-placed-text">Last clip placed at {meter.placed + 1}</span>
        )}
        <span className="rank-space" />
        {lost && (
          <button type="button" className="btn small" onClick={() => center(meter.compare, true)}>
            <Crosshair size={14} />
            Back to the compared clip
          </button>
        )}
        <div className="seg small" role="group" aria-label="What the rank meter shows">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={mode === m.id ? 'on' : ''}
              aria-pressed={mode === m.id}
              data-tip={m.tip}
              onClick={(e) => {
                e.currentTarget.blur()
                update({ rankMeter: m.id })
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {mode !== 'off' && (
        <Stripes
          meter={meter}
          frame={
            mode === 'thumbnails' && view.width > 0 && total > 0
              ? { left: view.left / total, width: Math.min(1, view.width / total) }
              : null
          }
          onSeek={
            mode === 'thumbnails'
              ? (fraction, smooth) => {
                  const row = rowRef.current
                  if (row) scrollTo(fraction * total - row.clientWidth / 2, smooth)
                }
              : null
          }
        />
      )}

      {mode === 'thumbnails' && (
        <div
          ref={rowRef}
          className="rm-row"
          onWheel={wheel}
          onPointerDown={() => cancelAnimationFrame(animation.current)}
        >
          <div className="rm-track" style={{ width: total }}>
            {places.first >= 0 && places.last > places.first && (
              <div
                className="rm-band"
                style={{
                  left: PAD + places.first * stride,
                  width: (places.last - places.first) * stride
                }}
              />
            )}
            {gapsInView}
            {drawn.map(slot)}
          </div>
        </div>
      )}
    </div>
  )
}
