import { House, LayoutGrid, Search, Settings, Shuffle } from 'lucide-react'
import { useMemo } from 'react'
import { formatChord, effectiveKeymap } from '@shared/keymap'
import { useApp } from '../lib/store'
import { KeyHint } from './KeyHint'
import { TopLogo } from './TopLogo'
import { ON_ACCENT } from '../lib/keyHintStyle'

export function TopBar(): React.JSX.Element {
  const query = useApp((s) => s.filters.query)
  const setFilters = useApp((s) => s.setFilters)
  const randomClip = useApp((s) => s.randomClip)
  const openSettings = useApp((s) => s.openSettings)
  const openProjects = useApp((s) => s.openProjects)
  const setView = useApp((s) => s.setView)
  const view = useApp((s) => s.view)
  const projectId = useApp((s) => s.projectId)
  const testCopy = useApp((s) => s.appInfo.testCopy)
  const overrides = useApp((s) => s.user.settings.keymap)
  const keymap = useMemo(() => effectiveKeymap(overrides), [overrides])
  const chord = (id: string): string => formatChord(keymap[id]?.[0] ?? '').replace('Ctrl+', 'Ctrl ')

  return (
    <header className="topbar">
      <div className="brand">
        <TopLogo />
        <span className="brand-name">Clip Shelf</span>
        {testCopy && <span className="test-badge">TEST</span>}
      </div>
      <label className="search">
        <Search size={18} strokeWidth={1.75} />
        <input
          id="search-input"
          type="search"
          value={query}
          placeholder="Search notes, tags and file names"
          aria-label="Search clips"
          onChange={(e) => setFilters({ query: e.target.value })}
        />
        <KeyHint>{chord('search')}</KeyHint>
      </label>
      <div className="topbar-actions">
        {view === 'projects' ? (
          <button
            className="btn lg"
            aria-label="Home"
            data-tip="Back to the library"
            onClick={() => setView('library')}
          >
            <House size={18} strokeWidth={1.75} />
            <span className="lbl">Home</span>
          </button>
        ) : (
          <>
            <button className="btn lg primary" onClick={randomClip}>
              <Shuffle size={18} strokeWidth={2} />
              Random clip
              <KeyHint style={ON_ACCENT}>{chord('random')}</KeyHint>
            </button>
            <button
              className={'btn lg' + (projectId ? ' on' : '')}
              aria-label="Projects"
              data-tip="Your projects"
              onClick={openProjects}
            >
              <LayoutGrid size={18} strokeWidth={1.75} />
              <span className="lbl">Projects</span>
            </button>
          </>
        )}
        <button
          className="btn lg icon"
          aria-label="Settings"
          data-tip={chord('openSettings') ? `Settings (${chord('openSettings')})` : 'Settings'}
          onClick={() => openSettings()}
        >
          <Settings size={18} strokeWidth={1.75} />
        </button>
      </div>
    </header>
  )
}
