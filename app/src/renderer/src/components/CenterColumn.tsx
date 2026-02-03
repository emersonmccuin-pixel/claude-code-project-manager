import { useState, useCallback } from 'react'
import TabBar from './TabBar'
import TerminalPanel from './TerminalPanel'
import ClaudeTerminalPanel from './ClaudeTerminalPanel'
import type { TerminalTab } from '@shared/types'
import './CenterColumn.css'

// Default tabs for Phase 2
// Claude tab now uses the Agent SDK directly instead of spawning the CLI
const DEFAULT_TABS: TerminalTab[] = [
  { id: 'claude', title: 'Claude', type: 'claude', projectPath: '.', cwd: '.' },
  { id: 'terminal', title: 'Terminal', type: 'terminal', shell: 'powershell.exe', args: [], cwd: '.' }
]

function CenterColumn(): JSX.Element {
  const [tabs] = useState<TerminalTab[]>(DEFAULT_TABS)
  const [activeTabId, setActiveTabId] = useState<string>('claude')

  const handleTabSelect = useCallback((tabId: string) => {
    setActiveTabId(tabId)
  }, [])

  return (
    <div className="center-column">
      <TabBar
        tabs={tabs}
        activeTabId={activeTabId}
        onTabSelect={handleTabSelect}
      />
      <div className="terminal-container">
        {/* Render all tabs but only show active one - keeps sessions alive */}
        {tabs.map(tab => (
          tab.type === 'claude' ? (
            <ClaudeTerminalPanel
              key={tab.id}
              tab={tab}
              isActive={tab.id === activeTabId}
            />
          ) : (
            <TerminalPanel
              key={tab.id}
              tab={tab}
              isActive={tab.id === activeTabId}
            />
          )
        ))}
      </div>
    </div>
  )
}

export default CenterColumn
