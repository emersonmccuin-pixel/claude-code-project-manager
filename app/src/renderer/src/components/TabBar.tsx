import type { TerminalTab } from '@shared/types'
import './TabBar.css'

interface TabBarProps {
  tabs: TerminalTab[]
  activeTabId: string
  onTabSelect: (tabId: string) => void
}

function TabBar({ tabs, activeTabId, onTabSelect }: TabBarProps): JSX.Element {
  return (
    <div className="tab-bar">
      <div className="tab-list">
        {tabs.map(tab => (
          <button
            key={tab.id}
            className={`tab ${tab.id === activeTabId ? 'active' : ''}`}
            onClick={() => onTabSelect(tab.id)}
            title={tab.type === 'claude' ? 'Claude Code session' : 'Terminal'}
          >
            <span className="tab-icon">
              {tab.type === 'claude' ? '✨' : '>_'}
            </span>
            <span className="tab-title">{tab.title}</span>
          </button>
        ))}
      </div>
      <div className="tab-actions">
        <button className="add-tab-btn" disabled title="Add terminal (coming soon)">
          +
        </button>
      </div>
    </div>
  )
}

export default TabBar
