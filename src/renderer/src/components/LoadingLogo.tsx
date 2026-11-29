import { useEffect, useRef } from 'react'
import { rememberedMotion } from '@shared/uiPrefs'
import { LogoAnimator } from '../lib/logoAnimator'
import { storedMotion } from '../lib/motion'
import { Logo } from './Logo'

/**
 * The logo on the loading screen: the clips drop onto the shelf. Loading never waits for it. The
 * settings are not read yet, so it goes by what was remembered from the last time.
 */
export function LoadingLogo(): React.JSX.Element {
  const art = useRef<SVGSVGElement>(null)

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const { off, scale } = rememberedMotion(storedMotion(), reduced)
    if (off) return
    const logo = new LogoAnimator(art.current!, (ms) => ms * scale)
    void logo.dropOntoShelf(190)
    return () => logo.cancel()
  }, [])

  return <Logo size={150} ref={art} />
}
