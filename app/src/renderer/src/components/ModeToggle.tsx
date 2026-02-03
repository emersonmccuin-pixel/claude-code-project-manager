/**
 * ModeToggle - Radio buttons for Claude permission mode
 * Phase 4a: Normal, Plan, Bypass Permissions
 */

import type { PermissionMode } from '@shared/types'
import './SessionControls.css'

interface ModeOption {
  value: PermissionMode
  label: string
  description: string
}

const MODE_OPTIONS: ModeOption[] = [
  {
    value: 'default',
    label: 'Normal',
    description: 'Asks permission for edits'
  },
  {
    value: 'plan',
    label: 'Plan',
    description: 'Plans but doesn\'t execute'
  },
  {
    value: 'acceptEdits',
    label: 'Bypass',
    description: 'Auto-approves all actions'
  }
]

interface ModeToggleProps {
  mode: PermissionMode
  onModeChange: (mode: PermissionMode) => void
  disabled?: boolean
}

function ModeToggle({ mode, onModeChange, disabled }: ModeToggleProps): JSX.Element {
  return (
    <div className="mode-toggle">
      <div className="mode-toggle-label">Permission Mode</div>
      <div className="mode-options">
        {MODE_OPTIONS.map((option) => (
          <label
            key={option.value}
            className={`mode-option ${mode === option.value ? 'active' : ''} ${disabled ? 'disabled' : ''}`}
            title={option.description}
          >
            <input
              type="radio"
              name="permission-mode"
              value={option.value}
              checked={mode === option.value}
              onChange={() => onModeChange(option.value)}
              disabled={disabled}
            />
            <span className="mode-option-label">{option.label}</span>
          </label>
        ))}
      </div>
    </div>
  )
}

export default ModeToggle
