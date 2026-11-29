import { useEffect, useState, useRef } from 'react'
import { LOGO_CLIPS, LOGO_VIEWBOX, type LogoPartId } from '@shared/logo'
import { dropKeyframes } from '@shared/logoMotion'
import { rememberedMotion } from '@shared/uiPrefs'
import { storedMotion } from '../lib/motion'
import { Logo } from './Logo'

const SIZE = 150
const PARTS: LogoPartId[] = ['shelf', ...LOGO_CLIPS.map((c) => c.id)]
/** The clips start 90 units of the drawing above their place. */
const DROP_PX = (90 * SIZE) / Number(LOGO_VIEWBOX.split(' ')[2])
const DROP_MS = 520
const NEXT_CLIP_MS = 190
const REST_MS = 250
/** How long the logo takes to fade away. All times are at normal speed. */
const LEAVE_MS = 450

/**
 * The loading screen. The clips drop onto the shelf, and loading never waits for that: when the
 * library is ready the app shows behind the logo, and the logo fades away once the clips have
 * landed. Clicks and keys go straight to the app by then.
 *
 * Showing a big library keeps the page busy for a moment, right during the drop. So every part is a
 * layer of its own and the browser plays the movement by itself.
 */
export function Splash({ ready }: { ready: boolean }): React.JSX.Element | null {
  const art = useRef<HTMLDivElement>(null)
  // The settings are not read yet, so it goes by what was remembered from the last time.
  const [motion] = useState(() =>
    rememberedMotion(storedMotion(), window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  )
  const [landed, setLanded] = useState(false)
  const [gone, setGone] = useState(false)
  const leaving = ready && landed

  useEffect(() => {
    if (motion.off) return
    const frames = dropKeyframes(DROP_PX, 100 / DROP_MS)
    const drops = LOGO_CLIPS.map((clip, i) =>
      art.current!.querySelector(`[data-layer="${clip.id}"]`)!.animate(frames, {
        duration: DROP_MS * motion.scale,
        delay: i * NEXT_CLIP_MS * motion.scale,
        fill: 'both'
      })
    )
    const total = (LOGO_CLIPS.length - 1) * NEXT_CLIP_MS + DROP_MS + REST_MS
    // A timer and not the end of the animation: that also fires when the window is hidden, so the
    // logo can never stay over the app.
    const timer = setTimeout(() => setLanded(true), total * motion.scale)
    return () => {
      clearTimeout(timer)
      drops.forEach((drop) => drop.cancel())
    }
  }, [motion])

  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => setGone(true), LEAVE_MS * motion.scale)
    return () => clearTimeout(timer)
  }, [leaving, motion])

  // Without animations there is nothing to wait for.
  if (gone || (ready && motion.off)) return null

  return (
    <div
      className={'splash' + (ready ? ' over' : '') + (leaving ? ' leaving' : '')}
      style={{ '--splash-scale': motion.scale } as React.CSSProperties}
      aria-hidden={ready}
    >
      {!ready && <div className="titlebar-fill" />}
      <div className="splash-logo" ref={art} style={{ width: SIZE, height: SIZE }}>
        {PARTS.map((id) => (
          <div key={id} className="splash-layer" data-layer={id}>
            <Logo size={SIZE} only={id} />
          </div>
        ))}
      </div>
      <span className="splash-text">Loading your library…</span>
    </div>
  )
}
