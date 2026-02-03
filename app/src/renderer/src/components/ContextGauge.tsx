/**
 * ContextGauge - Visual bar showing context window usage
 * Phase 4a: Green/Yellow/Red based on percentage
 */

import type { ContextUsage } from '@shared/types'
import './SessionControls.css'

interface ContextGaugeProps {
  usage: ContextUsage | null
}

function getGaugeColor(percentage: number): string {
  if (percentage >= 90) return 'var(--error)'      // Red
  if (percentage >= 70) return 'var(--warning)'    // Yellow/Orange
  return 'var(--success)'                          // Green
}

function formatTokens(tokens: number): string {
  if (tokens >= 1000000) {
    return `${(tokens / 1000000).toFixed(1)}M`
  }
  if (tokens >= 1000) {
    return `${(tokens / 1000).toFixed(1)}K`
  }
  return tokens.toString()
}

function ContextGauge({ usage }: ContextGaugeProps): JSX.Element {
  const percentage = usage?.percentage ?? 0
  const color = getGaugeColor(percentage)

  return (
    <div className="context-gauge">
      <div className="context-gauge-header">
        <span className="context-gauge-label">Context</span>
        <span className="context-gauge-percentage" style={{ color }}>
          {usage ? `${percentage}%` : '--'}
        </span>
      </div>
      <div className="context-gauge-bar-container">
        <div
          className="context-gauge-bar"
          style={{
            width: `${percentage}%`,
            backgroundColor: color
          }}
        />
      </div>
      {usage && (
        <div className="context-gauge-details">
          <span>{formatTokens(usage.usedTokens)} / {formatTokens(usage.maxTokens)} tokens</span>
        </div>
      )}
    </div>
  )
}

export default ContextGauge
