import { useEffect, useRef } from 'react'
import { ConfirmDialog, Toasts } from './components/Overlays'
import { PublishDialog } from './components/PublishDialog'
import { Library } from './components/Library'
import { NewPresetDialog } from './components/NewPresetDialog'
import { Player } from './components/Player'
import { ProjectOrder } from './components/ProjectOrder'
import { ProjectsPage } from './components/ProjectsPage'
import { Settings } from './components/Settings'
import { Sidebar } from './components/Sidebar'
import { Splash } from './components/Splash'
import { StatusBar } from './components/StatusBar'
import { Tooltips } from './components/Tooltips'
import { TopBar } from './components/TopBar'
import { useHotkeys } from './lib/hotkeys'
import { storeMotion } from './lib/motion'
import { DIALOG_DIM, MODAL_DIM, combineDim, resolveMotion } from '@shared/uiPrefs'
import { useApp, useSettings } from './lib/store'

export default function App(): React.JSX.Element {
  const ready = useApp((s) => s.ready)
  const view = useApp((s) => s.view)
  const inProject = useApp((s) => s.projectId !== null)
  const project = useApp((s) =>
    s.projectId ? (s.user.projects.find((p) => p.id === s.projectId) ?? null) : null
  )
  const tab = useApp((s) => s.projectTab)
  const init = useApp((s) => s.init)
  useHotkeys()

  // Animations: the mode, and the speed as a multiplier on the animation tokens in the styles.
  const { animations, animationSpeed, settingsView } = useSettings()
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = (): void => {
      const m = resolveMotion(animations, animationSpeed, query.matches)
      const root = document.documentElement
      root.dataset.anim = m.off ? 'off' : 'on'
      root.style.setProperty('--anim-scale', String(m.scale))
    }
    apply()
    query.addEventListener('change', apply)
    return () => query.removeEventListener('change', apply)
  }, [animations, animationSpeed])

  // Only once the settings are read, so the defaults never overwrite what was remembered.
  useEffect(() => {
    if (ready) storeMotion(animations, animationSpeed)
  }, [ready, animations, animationSpeed])

  // The window buttons of the system sit on top of the page, so they are darkened by hand to
  // match the dark layer behind the settings window and dialogs.
  const modalOpen = view === 'settings' && settingsView === 'window'
  const confirmOpen = useApp((s) => s.confirm !== null || s.newPresetOpen)
  const modalWasOpen = useRef(false)
  useEffect(() => {
    const alpha = combineDim([modalOpen ? MODAL_DIM : 0, confirmOpen ? DIALOG_DIM : 0])
    const motion = resolveMotion(
      animations,
      animationSpeed,
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
    // Only the opening of the settings window fades in. Closing and dialogs are instant.
    const fadeMs = modalOpen && !modalWasOpen.current && !motion.off ? 50 * motion.scale : 0
    modalWasOpen.current = modalOpen
    window.api.setTitleBarDim(alpha, fadeMs)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalOpen, confirmOpen])

  useEffect(() => {
    void init()
  }, [init])

  // Lets the styles know which platform this is (macOS keeps its own window buttons).
  const platform = useApp((s) => s.appInfo.platform)
  useEffect(() => {
    if (platform) document.documentElement.dataset.platform = platform
  }, [platform])

  // The loading screen stays on top for a moment after the app is there, so it keeps its place here.
  return (
    <>
      {ready && (
        <div className="app">
          {view === 'player' ? (
            <Player />
          ) : view === 'settings' && settingsView === 'page' ? (
            <Settings />
          ) : (
            <>
              <TopBar />
              <div className="app-body">
                {view === 'projects' ? (
                  <ProjectsPage />
                ) : (
                  <>
                    {!inProject && <Sidebar />}
                    {project && tab === 'order' ? <ProjectOrder project={project} /> : <Library />}
                  </>
                )}
              </div>
            </>
          )}
          {view === 'settings' && settingsView === 'window' && <Settings modal />}
          <StatusBar />
          <ConfirmDialog />
          <PublishDialog />
          <NewPresetDialog />
          <Toasts />
          <Tooltips />
        </div>
      )}
      <Splash ready={ready} />
    </>
  )
}
