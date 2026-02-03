/**
 * ProjectDetails - Display details and actions for the active project
 *
 * Shows:
 * - Project name and path
 * - Session status (active/inactive)
 * - Action buttons (Open in VS Code, Open in Explorer)
 */

import { useCallback, useState } from 'react'
import { useActiveProject, useSessionRegistry } from '../stores/project-store'
import './ProjectDetails.css'

function ProjectDetails(): JSX.Element {
  const activeProject = useActiveProject()
  const sessionRegistry = useSessionRegistry()
  const [actionStatus, setActionStatus] = useState<string | null>(null)

  const hasSession = activeProject?.path
    ? sessionRegistry[activeProject.path] !== undefined
    : false

  const handleOpenInVSCode = useCallback(async () => {
    if (!activeProject?.path) return

    setActionStatus('Opening VS Code...')
    console.log('[ProjectDetails] Opening in VS Code:', activeProject.path)

    try {
      const result = await window.api.projectActions.openInVSCode(activeProject.path)
      if (result.success) {
        setActionStatus('Opened in VS Code')
      } else {
        setActionStatus(`Error: ${result.error}`)
      }
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err)
      setActionStatus(`Error: ${error}`)
    }

    // Clear status after 2 seconds
    setTimeout(() => setActionStatus(null), 2000)
  }, [activeProject?.path])

  const handleOpenInExplorer = useCallback(async () => {
    if (!activeProject?.path) return

    setActionStatus('Opening Explorer...')
    console.log('[ProjectDetails] Opening in Explorer:', activeProject.path)

    try {
      const result = await window.api.projectActions.openInExplorer(activeProject.path)
      if (result.success) {
        setActionStatus('Opened in Explorer')
      } else {
        setActionStatus(`Error: ${result.error}`)
      }
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err)
      setActionStatus(`Error: ${error}`)
    }

    // Clear status after 2 seconds
    setTimeout(() => setActionStatus(null), 2000)
  }, [activeProject?.path])

  if (!activeProject) {
    return (
      <div className="project-details">
        <div className="project-details-empty">
          <p className="empty-title">No project active</p>
          <p className="empty-hint">Double-click a project in the tree to activate it</p>
        </div>
      </div>
    )
  }

  return (
    <div className="project-details">
      {/* Project name */}
      <div className="detail-row">
        <span className="detail-label">Project</span>
        <span className="detail-value detail-name" title={activeProject.path}>
          {activeProject.name}
        </span>
      </div>

      {/* Path */}
      <div className="detail-row">
        <span className="detail-label">Path</span>
        <span className="detail-value detail-path" title={activeProject.path}>
          {activeProject.path}
        </span>
      </div>

      {/* Session status */}
      <div className="detail-row">
        <span className="detail-label">Session</span>
        <span className={`detail-value detail-session ${hasSession ? 'has-session' : ''}`}>
          {hasSession ? '● Active' : '○ None'}
        </span>
      </div>

      {/* Markers */}
      {activeProject.markers.length > 0 && (
        <div className="detail-row">
          <span className="detail-label">Type</span>
          <span className="detail-value detail-markers">
            {activeProject.markers.join(', ')}
          </span>
        </div>
      )}

      {/* Action buttons */}
      <div className="detail-actions">
        <button
          className="action-button"
          onClick={handleOpenInVSCode}
          title="Open project in VS Code"
        >
          <span className="action-icon">💻</span>
          VS Code
        </button>
        <button
          className="action-button"
          onClick={handleOpenInExplorer}
          title="Open project folder in Explorer"
        >
          <span className="action-icon">📁</span>
          Explorer
        </button>
      </div>

      {/* Action status */}
      {actionStatus && (
        <div className="action-status">
          {actionStatus}
        </div>
      )}
    </div>
  )
}

export default ProjectDetails
