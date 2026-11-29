// Decides what the logo in the top bar is doing: the easter egg, showing a big scan, jumping for a
// published project or dozing off. Only one at a time, and nothing in the app waits for it.

import { LOGO_CLIPS, logoPalette } from '@shared/logo'
import { isBigScan } from '@shared/logoMotion'
import { LogoAnimator } from './logoAnimator'
import { onPublished } from './logoEvents'
import { motionMs } from './motion'
import { useApp } from './store'

/** Without a next click the clips stand up again. */
const SETTLE_MS = 3500
/** How long without any input before it dozes off. Shorter while developing, to try it. */
const DOZE_AFTER_MS = import.meta.env.DEV ? 20_000 : 5 * 60_000
const INPUT_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'wheel']

type Doing = 'nothing' | 'egg' | 'fall' | 'publish' | 'scan' | 'doze' | 'wake'

/** A copy of the left clip that tumbles down and disappears behind the status bar. */
function dropCopy(logo: LogoAnimator): HTMLElement {
  const clip = LOGO_CLIPS[0]
  // The box is around the tilted clip, so only its middle is used.
  const { box, lean, scale } = logo.leftClip()
  const width = clip.width * scale
  const height = clip.height * scale
  const x = box.x + box.width / 2 - width / 2
  const y = box.y + box.height / 2 - height / 2

  const copy = document.createElement('div')
  copy.className = 'logo-falling'
  Object.assign(copy.style, {
    width: `${width}px`,
    height: `${height}px`,
    borderRadius: `${clip.radius * scale}px`,
    background: logoPalette('orange').left
  })
  document.body.appendChild(copy)
  const at = (left: number, top: number, degrees: number): string =>
    `translate(${left}px, ${top}px) rotate(${degrees}deg)`
  copy.animate(
    [{ transform: at(x, y, -lean) }, { transform: at(x + 24, window.innerHeight, -lean - 260) }],
    { duration: motionMs(950), easing: 'cubic-bezier(0.45, 0, 0.85, 0.55)', fill: 'forwards' }
  ).onfinish = () => copy.remove()
  return copy
}

export function runLogoShow(
  svg: SVGSVGElement,
  zz: HTMLElement
): { click: () => void; stop: () => void } {
  const logo = new LogoAnimator(svg, motionMs)
  let doing: Doing = 'nothing'
  /** How far the easter egg is: one step per click. */
  let step = 0
  let settleTimer: ReturnType<typeof setTimeout> | undefined
  let idleTimer: ReturnType<typeof setTimeout> | undefined
  let lastInput = Date.now()
  let falling: HTMLElement | null = null

  /** False when animations are switched off. */
  const moves = (): boolean => motionMs(1) > 0
  const busyScanning = (): boolean => isBigScan(useApp.getState().jobs) && document.hasFocus()
  const showZz = (on: boolean): void => void zz.classList.toggle('on', on)

  function begin(next: Doing): void {
    logo.cancel()
    clearTimeout(settleTimer)
    showZz(false)
    doing = next
  }

  function done(): void {
    doing = 'nothing'
    void maybeScan()
  }

  // Only while the window is focused, so it costs nothing next to a game.
  async function maybeScan(): Promise<void> {
    if (doing !== 'nothing' || !moves() || !busyScanning()) return
    begin('scan')
    while (busyScanning() && moves()) {
      if (!(await logo.dropOntoShelf(150)) || !(await logo.wait(900))) return
    }
    doing = 'nothing'
  }

  async function publish(): Promise<void> {
    if (doing === 'fall' || !moves()) return
    begin('publish')
    logo.reset()
    if (await logo.jump()) done()
  }

  async function standUp(): Promise<void> {
    step = 0
    logo.cancel()
    if (await logo.standUp()) done()
  }

  async function click(): Promise<void> {
    if (doing === 'fall' || !moves()) return
    if (doing !== 'egg') step = 0
    begin('egg')
    step++
    if (step < 3) {
      settleTimer = setTimeout(() => void standUp(), SETTLE_MS)
      if (step === 1) {
        logo.reset()
        await logo.push()
      } else await logo.tipOver()
      return
    }
    doing = 'fall'
    step = 0
    if (!(await logo.fallFurther())) return
    falling = dropCopy(logo)
    if (await logo.recover()) done()
  }

  function armDoze(ms: number): void {
    clearTimeout(idleTimer)
    idleTimer = setTimeout(() => void maybeDoze(), ms)
  }

  async function maybeDoze(): Promise<void> {
    const idle = Date.now() - lastInput
    // The timer never stops, whatever happens to a doze.
    armDoze(idle < DOZE_AFTER_MS ? DOZE_AFTER_MS - idle : DOZE_AFTER_MS)
    if (idle < DOZE_AFTER_MS || doing !== 'nothing' || !moves()) return
    begin('doze')
    logo.reset()
    if (await logo.slideDown()) showZz(document.hasFocus())
  }

  // Runs for every mouse move, so it does next to nothing unless the logo sleeps.
  async function onInput(): Promise<void> {
    lastInput = Date.now()
    if (doing !== 'doze') return
    begin('wake')
    if (await logo.wake()) done()
  }

  const onFocus = (): void => {
    if (doing === 'doze') showZz(true)
    else void maybeScan()
  }
  const onBlur = (): void => showZz(false)
  const input = (): void => void onInput()

  const offPublished = onPublished(() => void publish())
  const offStore = useApp.subscribe((state, before) => {
    if (state.jobs !== before.jobs) void maybeScan()
    // Changed Animations settings: stand still, the next moment follows the new setting.
    if (state.user.settings.animations !== before.user.settings.animations) {
      begin('nothing')
      logo.reset()
    }
  })
  INPUT_EVENTS.forEach((name) => window.addEventListener(name, input, true))
  window.addEventListener('focus', onFocus)
  window.addEventListener('blur', onBlur)
  armDoze(DOZE_AFTER_MS)
  void maybeScan()

  return {
    click: () => void click(),
    stop: () => {
      begin('nothing')
      clearTimeout(idleTimer)
      falling?.remove()
      offPublished()
      offStore()
      INPUT_EVENTS.forEach((name) => window.removeEventListener(name, input, true))
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('blur', onBlur)
    }
  }
}
