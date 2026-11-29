import { useEffect, useRef } from 'react'
import { runLogoShow } from '../lib/logoShow'
import { Logo } from './Logo'

/**
 * The logo at the top left. Clicking it does something, but that is a hidden surprise: it is no
 * button on purpose, with no pointer cursor and no place in the tab order.
 */
export function TopLogo(): React.JSX.Element {
  const art = useRef<SVGSVGElement>(null)
  const zz = useRef<HTMLSpanElement>(null)
  const show = useRef<ReturnType<typeof runLogoShow> | null>(null)

  useEffect(() => {
    const running = runLogoShow(art.current!, zz.current!)
    show.current = running
    return () => {
      show.current = null
      running.stop()
    }
  }, [])

  return (
    <div className="logo-spot" onClick={() => show.current?.click()}>
      <Logo size={46} ref={art} />
      <span className="logo-zz" ref={zz} aria-hidden="true">
        z z
      </span>
    </div>
  )
}
