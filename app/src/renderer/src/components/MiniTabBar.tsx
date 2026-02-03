/**
 * MiniTabBar - Small tab bar for switching content sections
 * Used in the right column to toggle between Details and Tasks views
 */

import './MiniTabBar.css'

export interface MiniTab {
  id: string
  label: string
  disabled?: boolean
}

interface MiniTabBarProps {
  tabs: MiniTab[]
  activeTab: string
  onTabChange: (tabId: string) => void
}

function MiniTabBar({ tabs, activeTab, onTabChange }: MiniTabBarProps): JSX.Element {
  return (
    <div className="mini-tab-bar" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          className={`mini-tab ${activeTab === tab.id ? 'active' : ''} ${tab.disabled ? 'disabled' : ''}`}
          onClick={() => !tab.disabled && onTabChange(tab.id)}
          disabled={tab.disabled}
          role="tab"
          aria-selected={activeTab === tab.id}
          aria-disabled={tab.disabled}
          title={tab.disabled ? `${tab.label} (coming soon)` : tab.label}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}

export default MiniTabBar
