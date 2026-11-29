import { useEffect, useState, useRef } from 'react'
import { rememberedMotion } from '@shared/uiPrefs'
import { LogoAnimator } from '../lib/logoAnimator'
import { storedMotion } from '../lib/motion'
import { Logo } from './Logo'

/** How long the logo takes to fade away, at normal speed. */
const LEAVE_MS = 450

/**
 * The loading screen. The clips drop onto the shelf, and loading never waits for that: when the
 * library is ready the app shows behind the logo, and the logo fades away once the clips have
 * landed. Clicks and keys go straight to the app by then.
 */
export function Splash({ ready }: { ready: boolean }): React.JSX.Element | null {
  const art = useRef<SVGSVGElement>(null)
  // The settings are not read yet, so it goes by what was remembered from the last time.
  const [motion] = useState(() =>
    rememberedMotion(storedMotion(), window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  )
  const [landed, setLanded] = useState(false)
  const [gone, setGone] = useState(false)
  const leaving = ready && landed

  useEffect(() => {
    if (motion.off) return
    const logo = new LogoAnimator(art.current!, (ms) => ms * motion.scale)
    void logo
      .dropOntoShelf(190)
      .then((done) => done && logo.wait(250))
      .then((done) => done && setLanded(true))
    // Whatever happens to the animation, the logo never stays over the app.
    const latest = setTimeout(() => setLanded(true), 3000 * motion.scale)
    return () => {
      clearTimeout(latest)
      logo.cancel()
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
      <div className="splash-logo">
        <Logo size={150} ref={art} />
      </div>
      <span className="splash-text">Loading your library…</span>
    </div>
  )
}
