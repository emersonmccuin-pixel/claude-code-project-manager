import { useState, useCallback, useEffect } from 'react'
import LeftColumn from './components/LeftColumn'
import CenterColumn from './components/CenterColumn'
import RightColumn from './components/RightColumn'
import StatusBar from './components/StatusBar'
import ErrorBoundary from './components/ErrorBoundary'
import { useProjectStore } from './stores/project-store'
import './App.css'

function App(): JSX.Element {
  const [leftCollapsed, setLeftCollapsed] = useState(false)

  // Phase 3a: Get initialization state from project store
  const isInitialized = useProjectStore(state => state.isInitialized)
  const isLoading = useProjectStore(state => state.isLoading)
  const error = useProjectStore(state => state.error)
  const projects = useProjectStore(state => state.projects)
  const initialize = useProjectStore(state => state.initialize)
  const activateProject = useProjectStore(state => state.activateProject)

  // Initialize the project store on mount
  useEffect(() => {
    console.log('[App] Initializing project store...')
    initialize()
  }, [initialize])

  // Log initialization status for Phase 3a testing
  useEffect(() => {
    if (isInitialized) {
      console.log('[App] Project store initialized')
      console.log('[App] Projects found:', projects.length)
      projects.forEach(p => {
        console.log(`  - ${p.name} (${p.markers.join(', ')})`)
      })
    }
  }, [isInitialized, projects])

  const toggleLeftColumn = useCallback(() => {
    setLeftCollapsed(prev => !prev)
  }, [])

  // Phase 6: Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      // Ignore if typing in an input field
      const target = e.target as HTMLElement
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
        return
      }

      // Ctrl+` (backtick) - Toggle left column
      if (e.ctrlKey && e.key === '`') {
        e.preventDefault()
        console.log('[App] Keyboard shortcut: Ctrl+` (toggle left column)')
        setLeftCollapsed(prev => !prev)
        return
      }

      // Ctrl+L - Clear terminal (handled by terminal component, but we log it)
      if (e.ctrlKey && e.key === 'l') {
        console.log('[App] Keyboard shortcut: Ctrl+L (clear terminal)')
        // Let it bubble to terminal component
        return
      }

      // Ctrl+1 through Ctrl+9 - Quick switch to project by position
      if (e.ctrlKey && e.key >= '1' && e.key <= '9') {
        e.preventDefault()
        const index = parseInt(e.key, 10) - 1
        if (index < projects.length) {
          const project = projects[index]
          console.log(`[App] Keyboard shortcut: Ctrl+${e.key} (switch to project ${project.name})`)
          activateProject(project.id)
        } else {
          console.log(`[App] Keyboard shortcut: Ctrl+${e.key} (no project at index ${index + 1})`)
        }
        return
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [projects, activateProject])

  // Show loading state while initializing (Phase 3a)
  if (isLoading && !isInitialized) {
    return (
      <div className="app-container app-loading">
        <div className="loading-message">
          Loading Project Command Center...
        </div>
      </div>
    )
  }

  // Show error state if initialization failed
  if (error && !isInitialized) {
    return (
      <div className="app-container app-error">
        <div className="error-message">
          <h2>Failed to initialize</h2>
          <p>{error}</p>
          <button onClick={() => window.location.reload()}>Retry</button>
        </div>
      </div>
    )
  }

  return (
    <ErrorBoundary>
      <div className="app-container">
        <div className="app-main">
          <ErrorBoundary>
            <LeftColumn collapsed={leftCollapsed} />
          </ErrorBoundary>
          <ErrorBoundary>
            <CenterColumn />
          </ErrorBoundary>
          <ErrorBoundary>
            <RightColumn />
          </ErrorBoundary>
        </div>
        <StatusBar
          leftCollapsed={leftCollapsed}
          onToggleLeft={toggleLeftColumn}
        />
      </div>
    </ErrorBoundary>
  )
}

export default App
