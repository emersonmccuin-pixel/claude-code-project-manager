import { useActiveProject } from '../stores/project-store'
import './StatusBar.css'

interface StatusBarProps {
  leftCollapsed: boolean
  onToggleLeft: () => void
}

function StatusBar({ leftCollapsed, onToggleLeft }: StatusBarProps): JSX.Element {
  const activeProject = useActiveProject()

  return (
    <div className="status-bar">
      <div className="status-left">
        <button
          className="collapse-toggle"
          onClick={onToggleLeft}
          title={leftCollapsed ? 'Show projects panel' : 'Hide projects panel'}
        >
          {leftCollapsed ? '»' : '« Hide'}
        </button>
      </div>
      <div className="status-center">
        {activeProject ? (
          <>
            <span className="status-item status-project-name" title={activeProject.path}>
              {activeProject.name}
            </span>
            <span className="status-item status-muted status-separator">•</span>
            <span className="status-item status-muted" title="Active project">
              Active
            </span>
          </>
        ) : (
          <span className="status-item status-muted">No project active</span>
        )}
      </div>
      <div className="status-right">
        <span className="status-item status-muted">Phase 4b</span>
      </div>
    </div>
  )
}

export default StatusBar
