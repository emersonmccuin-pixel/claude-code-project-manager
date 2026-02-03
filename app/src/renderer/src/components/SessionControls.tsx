/**
 * SessionControls - Container for mode toggle, context gauge, and action buttons
 * Phase 4a: Middle section of right column
 */

import { useEffect, useCallback } from 'react'
import ModeToggle from './ModeToggle'
import ContextGauge from './ContextGauge'
import { useSessionStore } from '../stores/session-store'
import { useActiveProject } from '../stores/project-store'
import type { PermissionMode } from '@shared/types'
import './SessionControls.css'

// Claude tab ID - must match the tab id in CenterColumn.tsx TABS array
const CLAUDE_TAB_ID = 'claude'

interface SessionControlsProps {
  onSettingsClick?: () => void
}

function SessionControls({ onSettingsClick }: SessionControlsProps): JSX.Element {
  const activeProject = useActiveProject()
  const { mode, contextUsage, setMode, setContextUsage, updateModeFromApi, clearContext, reset } = useSessionStore()

  // Reset state when project changes
  useEffect(() => {
    if (!activeProject) {
      reset()
      return
    }

    // Load initial mode from API
    window.api.claude.getMode(CLAUDE_TAB_ID).then((initialMode) => {
      console.log('[SessionControls] Initial mode from API:', initialMode)
      setMode(initialMode)
    }).catch((err) => {
      console.error('[SessionControls] Failed to get initial mode:', err)
    })

    // Load initial context usage
    window.api.claude.getContextUsage(CLAUDE_TAB_ID).then((usage) => {
      console.log('[SessionControls] Initial context usage:', usage)
      setContextUsage(usage)
    }).catch((err) => {
      console.error('[SessionControls] Failed to get context usage:', err)
    })
  }, [activeProject?.id, setMode, setContextUsage, reset])

  // Subscribe to context updates
  useEffect(() => {
    const cleanup = window.api.claude.onContextUpdate((tabId, usage) => {
      if (tabId === CLAUDE_TAB_ID) {
        console.log('[SessionControls] Context update received:', usage.percentage, '%')
        setContextUsage(usage)
      }
    })

    return cleanup
  }, [setContextUsage])

  // Handle mode change
  const handleModeChange = useCallback((newMode: PermissionMode) => {
    console.log('[SessionControls] Mode change requested:', newMode)
    updateModeFromApi(CLAUDE_TAB_ID, newMode)
  }, [updateModeFromApi])

  // Handle clear context
  const handleClearContext = useCallback(() => {
    if (!activeProject) return

    console.log('[SessionControls] Clear context requested')
    clearContext(CLAUDE_TAB_ID)
  }, [activeProject, clearContext])

  // No project active
  if (!activeProject) {
    return (
      <div className="session-controls session-controls-empty">
        <div className="session-controls-message">
          Activate a project to see session controls
        </div>
      </div>
    )
  }

  return (
    <div className="session-controls">
      <ModeToggle
        mode={mode}
        onModeChange={handleModeChange}
      />

      <div className="session-controls-divider" />

      <ContextGauge usage={contextUsage} />

      <div className="session-controls-actions">
        <button
          className="session-controls-button clear-button"
          onClick={handleClearContext}
          title="Start a new session (clears context)"
        >
          Clear Context
        </button>

        {onSettingsClick && (
          <button
            className="session-controls-button settings-button"
            onClick={onSettingsClick}
            title="Open settings"
          >
            ⚙ Settings
          </button>
        )}
      </div>
    </div>
  )
}

export default SessionControls
