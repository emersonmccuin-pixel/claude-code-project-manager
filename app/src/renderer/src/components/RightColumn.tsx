/**
 * RightColumn - Controls and project details panel
 *
 * Structure (Phase 5b):
 * - MiniTabBar: [Details] [Tasks]
 * - Top section: ProjectDetails or QuickTasks (switched by mini-tabs)
 * - Middle section: SessionControls (mode toggle, context gauge)
 * - Bottom section: Git Status + Pull Requests (Phase 5a/5b)
 */

import { useState, useCallback } from 'react'
import MiniTabBar, { type MiniTab } from './MiniTabBar'
import ProjectDetails from './ProjectDetails'
import QuickTasks from './QuickTasks'
import SessionControls from './SessionControls'
import GitStatus from './GitStatus'
import PRList from './PRList'
import './RightColumn.css'

const TABS: MiniTab[] = [
  { id: 'details', label: 'Details' },
  { id: 'tasks', label: 'Tasks' },
]

function RightColumn(): JSX.Element {
  const [activeTab, setActiveTab] = useState('details')
  const [showSettings, setShowSettings] = useState(false)

  const handleSettingsClick = useCallback(() => {
    // TODO: Open settings modal in Phase 6
    console.log('[RightColumn] Settings clicked')
    setShowSettings(!showSettings)
  }, [showSettings])

  return (
    <div className="right-column">
      {/* Mini tab bar */}
      <MiniTabBar
        tabs={TABS}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />

      {/* Top section - switchable content */}
      <div className="right-section top-section">
        {activeTab === 'details' && <ProjectDetails />}
        {activeTab === 'tasks' && <QuickTasks />}
      </div>

      {/* Divider */}
      <div className="section-divider" />

      {/* Middle section - Session controls (Phase 4a) */}
      <div className="right-section middle-section">
        <div className="section-header">Session Controls</div>
        <SessionControls onSettingsClick={handleSettingsClick} />
      </div>

      {/* Divider */}
      <div className="section-divider" />

      {/* Bottom section - Git Status (Phase 5a) */}
      <div className="right-section bottom-section">
        <div className="section-header">Git Status</div>
        <GitStatus />
      </div>

      {/* Divider */}
      <div className="section-divider" />

      {/* Pull Requests section (Phase 5b) */}
      <div className="right-section bottom-section">
        <div className="section-header">Pull Requests</div>
        <PRList />
      </div>
    </div>
  )
}

export default RightColumn
