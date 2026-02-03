/**
 * GitStatus - Displays git status for the active project
 * Phase 5a: Shows branch, uncommitted changes, ahead/behind remote
 */

import { useEffect, useState, useCallback } from 'react'
import { useActiveProject } from '../stores/project-store'
import type { GitStatus as GitStatusType } from '@shared/types'
import './GitStatus.css'

function GitStatus(): JSX.Element {
  const activeProject = useActiveProject()
  const [status, setStatus] = useState<GitStatusType | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Fetch git status when project changes
  useEffect(() => {
    if (!activeProject) {
      setStatus(null)
      setError(null)
      return
    }

    const fetchStatus = async (): Promise<void> => {
      setIsLoading(true)
      setError(null)

      try {
        console.log('[GitStatus] Fetching status for:', activeProject.path)
        const result = await window.api.git.getStatus(activeProject.path)
        console.log('[GitStatus] Status received:', result)
        setStatus(result)
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to get git status'
        console.error('[GitStatus] Error:', message)
        setError(message)
      } finally {
        setIsLoading(false)
      }
    }

    fetchStatus()
  }, [activeProject?.path])

  // Handle manual refresh
  const handleRefresh = useCallback(async () => {
    if (!activeProject) return

    setIsLoading(true)
    setError(null)

    try {
      console.log('[GitStatus] Refreshing status for:', activeProject.path)
      const result = await window.api.git.refresh(activeProject.path)
      console.log('[GitStatus] Refresh result:', result)
      setStatus(result)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to refresh git status'
      console.error('[GitStatus] Refresh error:', message)
      setError(message)
    } finally {
      setIsLoading(false)
    }
  }, [activeProject])

  // No project active
  if (!activeProject) {
    return (
      <div className="git-status git-status-empty">
        <div className="git-status-message">
          Activate a project to see git status
        </div>
      </div>
    )
  }

  // Loading state
  if (isLoading && !status) {
    return (
      <div className="git-status git-status-loading">
        <div className="git-status-spinner" />
        <span>Loading git status...</span>
      </div>
    )
  }

  // Error state
  if (error && !status) {
    return (
      <div className="git-status git-status-error">
        <span className="git-status-error-icon">!</span>
        <span className="git-status-error-text">{error}</span>
        <button
          className="git-status-refresh-button"
          onClick={handleRefresh}
          title="Retry"
        >
          ↻
        </button>
      </div>
    )
  }

  // Not a git repo
  if (status && !status.isGitRepo) {
    return (
      <div className="git-status git-status-no-git">
        <span className="git-status-no-git-icon">○</span>
        <span className="git-status-no-git-text">Not a git repository</span>
      </div>
    )
  }

  // Git status display
  if (!status) {
    return null
  }

  // Calculate total uncommitted changes
  const uncommittedTotal = status.staged + status.unstaged + status.untracked
  const hasChanges = uncommittedTotal > 0

  return (
    <div className="git-status">
      {/* Branch row */}
      <div className="git-status-row git-status-branch-row">
        <span className="git-status-branch-icon">⎇</span>
        <span className="git-status-branch-name">
          {status.branch || 'Unknown'}
          {status.isDetached && <span className="git-status-detached">(detached)</span>}
        </span>
        <button
          className={`git-status-refresh-button ${isLoading ? 'spinning' : ''}`}
          onClick={handleRefresh}
          disabled={isLoading}
          title="Refresh git status"
        >
          ↻
        </button>
      </div>

      {/* Changes row */}
      <div className="git-status-row git-status-changes-row">
        {hasChanges ? (
          <>
            {status.staged > 0 && (
              <span className="git-status-badge git-status-staged" title="Staged changes">
                +{status.staged}
              </span>
            )}
            {status.unstaged > 0 && (
              <span className="git-status-badge git-status-unstaged" title="Unstaged changes">
                ~{status.unstaged}
              </span>
            )}
            {status.untracked > 0 && (
              <span className="git-status-badge git-status-untracked" title="Untracked files">
                ?{status.untracked}
              </span>
            )}
          </>
        ) : (
          <span className="git-status-clean">Clean working tree</span>
        )}
      </div>

      {/* Remote tracking row (only if tracking a remote) */}
      {status.hasRemote && (
        <div className="git-status-row git-status-remote-row">
          {status.ahead > 0 && (
            <span className="git-status-ahead" title="Commits ahead of remote">
              ↑{status.ahead}
            </span>
          )}
          {status.behind > 0 && (
            <span className="git-status-behind" title="Commits behind remote">
              ↓{status.behind}
            </span>
          )}
          {status.ahead === 0 && status.behind === 0 && (
            <span className="git-status-synced">In sync with remote</span>
          )}
        </div>
      )}

      {/* No remote warning */}
      {!status.hasRemote && (
        <div className="git-status-row git-status-no-remote">
          <span className="git-status-no-remote-text">No remote tracking</span>
        </div>
      )}
    </div>
  )
}

export default GitStatus
