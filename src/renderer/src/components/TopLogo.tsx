import { useEffect, useRef } from 'react'
import { runLogoShow } from '../lib/logoShow'
import { Logo } from './Logo'

/** The logo at the top left. A button only for fun: the clips tip over one click at a time. */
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
    <button
      type="button"
      className="logo-button"
      aria-label="Clip Shelf logo"
      onClick={() => show.current?.click()}
    >
      <Logo size={46} ref={art} />
      <span className="logo-zz" ref={zz} aria-hidden="true">
        z z
      </span>
    </button>
  )
}
